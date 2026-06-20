import { NextRequest, NextResponse } from "next/server";
import { runAIModel, extractAIText } from "@/lib/cloudflare-ai";
import { createClient } from "@/lib/supabase/server";

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { prompt, currentIngredients, existingRecipe, messages, model } = await req.json();

    if (!prompt) {
      return NextResponse.json({ error: "Prompt is required" }, { status: 400 });
    }

    let systemPrompt = "";
    let userPrompt = "";

    if (existingRecipe) {
      // Modifying an existing recipe
      systemPrompt = `You are an expert chef. You modify existing recipes based on user instructions.
Output ONLY a valid JSON object matching the original recipe structure. Do NOT wrap it in markdown code blocks, do not explain. Just raw JSON:
{
  "title": "Modified Recipe Name in Czech",
  "description": "Short description of the modifications made in Czech",
  "servings": {
    "default": 4,
    "unit": "porcí"
  },
  "timing": {
    "prep_time_minutes": 15,
    "cook_time_minutes": 30,
    "total_time_minutes": 45
  },
  "difficulty": "easy",
  "categories": ["kategorie1", "kategorie2"],
  "macros": {
    "calories": 209,
    "protein": 17,
    "carbs": 23,
    "fat": 3,
    "sugars": 5
  },
  "ingredients": [
    {
      "section": "Těsto / Náplň / etc.",
      "items": [
        {
          "name": "surovina",
          "amount": 100,
          "unit": "g",
          "is_optional": false
        }
      ]
    }
  ],
  "instructions": [
    {
      "step": 1,
      "text": "Popis kroku v češtině",
      "duration_seconds": null
    }
  ]
}
Ensure all JSON keys and structure are identical to the format above. Keep difficulty as "easy", "medium", or "hard". Recalculate/update the macros block (including sugars) based on the modified ingredients. Keep the original media and owner settings if they are not affected, but return them inside the JSON.`;

      userPrompt = `Original Recipe:
${JSON.stringify(existingRecipe, null, 2)}

User request for modification: "${prompt}"`;
    } else if (messages && messages.length > 0) {
      // Stage-by-stage conversational assistant
      systemPrompt = `Jsi zkušený šéfkuchař a asistent. Pomáháš uživateli krok za krokem vymyslet a vytvořit perfektní recept na základě konverzace.
      
      POSTUP:
      1. Pokud od uživatele nemáš dostatek informací (např. o surovinách, typu jídla, zda sladké/slané, počet porcí, dietní preference), zeptej se na doplňující otázky. Pokládej krátké, přátelské a konkrétní otázky (max. 1-2 najednou). Odpovídej jako běžný text v češtině.
      2. Pokud tě uživatel požádá o vygenerování receptu (např. "vygeneruj", "vytvoř", "můžeš začít"), nebo pokud máš dostatek detailů k sestavení receptu, vygeneruj finální recept v přesném formátu JSON.
      
      Pokud generuješ recept, výstup musí být POUZE validní JSON objekt v tomto přesném formátu (bez markdown značek, bez doprovodného textu):
      {
        "title": "Kreativní název pokrmu v češtině",
        "description": "Lákavý popis receptu — co je to za pokrm a proč je výjimečný. Minimálně 2 věty.",
        "servings": {
          "default": 4,
          "unit": "porcí"
        },
        "timing": {
          "prep_time_minutes": 15,
          "cook_time_minutes": 30,
          "total_time_minutes": 45
        },
        "difficulty": "easy",
        "categories": ["kategorie1", "kategorie2"],
        "macros": {
          "calories": 209,
          "protein": 17,
          "carbs": 23,
          "fat": 3,
          "sugars": 5
        },
        "ingredients": [
          {
            "section": "Název sekce (Těsto / Náplň / Omáčka atd.)",
            "items": [
              { "name": "surovina", "amount": 200, "unit": "g", "is_optional": false },
              { "name": "další surovina", "amount": 2, "unit": "lžíce", "is_optional": false }
            ]
          }
        ],
        "instructions": [
          { "step": 1, "text": "Podrobný popis prvního kroku s konkrétní akcí.", "duration_seconds": null },
          { "step": 2, "text": "Podrobný popis druhého kroku.", "duration_seconds": null },
          { "step": 3, "text": "Podrobný popis třetího kroku.", "duration_seconds": null },
          { "step": 4, "text": "Podrobný popis čtvrtého kroku.", "duration_seconds": null },
          { "step": 5, "text": "Podrobný popis pátého kroku.", "duration_seconds": null }
        ]
      }
      Ujisti se, že pokud generuješ recept, nevrátíš žádný jiný text než samotný JSON. Pokud recept ještě negeneruješ, odpověz čistým textem v češtině bez JSON syntaxe.`;
    } else {
      // Generating a brand new recipe (compatibility fallback)
      const ingredientsContext = currentIngredients && currentIngredients.length > 0 
        ? `Suroviny, které chce uživatel použít: ${currentIngredients.join(", ")}`
        : "";

      systemPrompt = `Jsi zkušený šéfkuchař. Na základě požadavku uživatele vymysli kreativní, chutný a podrobný recept v češtině.

PRAVIDLA:
- Název receptu musí být správný a kreativní název pokrmu — NEPOUŽÍVEJ název suroviny jako název receptu.
- Pokud uživatel zmíní suroviny (např. "cottage, tvaroh, máslo"), vymysli z nich konkrétní pokrm (Tvarohový dortík, Krémový dezert, Palačinky s tvarohem atd.).
- Popis musí být lákavý a výstižný, minimálně 2 věty.
- Suroviny rozděl do logických sekcí (Těsto, Náplň, Poleva, atd.), každá sekce musí mít alespoň 2 suroviny.
- Postup musí mít MINIMÁLNĚ 5 podrobných kroků s konkrétními instrukcemi (teploty, časy, techniky).
- Každý krok popíše jednu konkrétní akci — ne obecné "smíchejte vše".
- Recept musí být realistický a skutečně chutný.
- MAKRA A KALORIE: Vždy odhadni a spočítej nutriční hodnoty (kalorie v kcal, bílkoviny v g, sacharidy v g, tuky v g, cukry v g) na jednu porci na základě zadaných surovin a jejich množství a zapiš je do pole 'macros'. Zvláštní pozornost věnuj cukrům (sugars), které jsou součástí sacharidů (carbs) - odhadni, kolik z celkových sacharidů tvoří cukry. Nikdy nepoužívej null ani 0 pro makra, pokud je to možné odhadnout.

Výstup musí být POUZE validní JSON objekt v tomto přesném formátu — bez markdown bloků, bez vysvětlení:
{
  "title": "Kreativní název pokrmu v češtině",
  "description": "Lákavý popis receptu — co je to za pokrm a proč je výjimečný. Minimálně 2 věty.",
  "servings": {
    "default": 4,
    "unit": "porcí"
  },
  "timing": {
    "prep_time_minutes": 15,
    "cook_time_minutes": 30,
    "total_time_minutes": 45
  },
  "difficulty": "easy",
  "categories": ["kategorie1", "kategorie2"],
  "macros": {
    "calories": 209,
    "protein": 17,
    "carbs": 23,
    "fat": 3,
    "sugars": 5
  },
  "ingredients": [
    {
      "section": "Název sekce (Těsto / Náplň / Omáčka atd.)",
      "items": [
        { "name": "surovina", "amount": 200, "unit": "g", "is_optional": false },
        { "name": "další surovina", "amount": 2, "unit": "lžíce", "is_optional": false }
      ]
    }
  ],
  "instructions": [
    { "step": 1, "text": "Podrobný popis prvního kroku s konkrétní akcí.", "duration_seconds": null },
    { "step": 2, "text": "Podrobný popis druhého kroku.", "duration_seconds": null },
    { "step": 3, "text": "Podrobný popis třetího kroku.", "duration_seconds": null },
    { "step": 4, "text": "Podrobný popis čtvrtého kroku.", "duration_seconds": null },
    { "step": 5, "text": "Podrobný popis pátého kroku.", "duration_seconds": null }
  ]
}
Difficulty must be "easy", "medium", or "hard". JSON must be valid — no comments, no markdown blocks.`;

      userPrompt = `Požadavek uživatele: "${prompt}"
${ingredientsContext}`;
    }

    const selectedModel = model || "@cf/meta/llama-3.1-70b-instruct";
    
    // Construct messages to send to Cloudflare AI
    let messagesToSend = [];
    if (existingRecipe) {
      messagesToSend = [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt }
      ];
    } else if (messages && messages.length > 0) {
      messagesToSend = [
        { role: "system", content: systemPrompt },
        ...messages
      ];
    } else {
      messagesToSend = [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt }
      ];
    }

    const aiOutput = await runAIModel(selectedModel, {
      messages: messagesToSend,
      max_tokens: 2048
    });

    console.log("AI Raw Output (Assistant):", aiOutput);

    let rawTextResponse = extractAIText(aiOutput).trim();
    let recipeData;
    let isConversational = false;

    try {
      let cleanedText = rawTextResponse;

      // Extract JSON structure between first { and last } to be highly resilient
      const firstBrace = cleanedText.indexOf("{");
      const lastBrace = cleanedText.lastIndexOf("}");
      if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
        cleanedText = cleanedText.substring(firstBrace, lastBrace + 1);
      }

      if (
        !cleanedText.startsWith("{") &&
        aiOutput?.response &&
        typeof aiOutput.response === "object"
      ) {
        recipeData = aiOutput.response;
      } else {
        recipeData = JSON.parse(cleanedText);
      }

      // Check if it's actually a recipe
      if (recipeData && (!recipeData.title || !recipeData.ingredients)) {
        if (messages && messages.length > 0) {
          isConversational = true;
        }
      }
    } catch (parseError) {
      if (messages && messages.length > 0) {
        isConversational = true;
      } else {
        console.error("Failed to parse AI JSON response:", parseError, aiOutput);
        return NextResponse.json({
          error: "Failed to parse AI response into structured recipe",
          rawOutput: aiOutput
        }, { status: 422 });
      }
    }

    if (isConversational) {
      return NextResponse.json({ message: rawTextResponse });
    }

    if (!recipeData || (typeof recipeData === "object" && Object.keys(recipeData).length === 0)) {
      return NextResponse.json({
        error: "AI model returned an empty recipe structure.",
        rawOutput: aiOutput
      }, { status: 422 });
    }

    // Add default metadata if not present
    if (!recipeData.media) {
      recipeData.media = existingRecipe?.media || {
        cover_image: null,
        gallery: [],
        videos: []
      };
    }
    if (!recipeData.source) {
      recipeData.source = {
        type: "manual",
        url: null,
        raw_input_text: `AI generated/modified based on prompt: "${prompt}"`
      };
    }

    return NextResponse.json({ recipe: recipeData });
  } catch (error: any) {
    console.error("AI Assistant API error:", error);
    return NextResponse.json({ error: error.message || "Internal server error" }, { status: 500 });
  }
}
