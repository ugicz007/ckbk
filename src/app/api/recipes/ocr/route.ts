import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { runAIModel, extractAIText } from "@/lib/cloudflare-ai";

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const model = (formData.get("model") as string | null) || "@cf/meta/llama-4-scout-17b-16e-instruct";
    const userId = user.id;

    if (!file) {
      return NextResponse.json({ error: "No image file provided" }, { status: 400 });
    }

    // 1. Convert file to base64 for Cloudflare Workers AI
    const arrayBuffer = await file.arrayBuffer();
    const base64Image = Buffer.from(arrayBuffer).toString("base64");
    const imageUrl = `data:${file.type || "image/jpeg"};base64,${base64Image}`;

    // 2. Upload the original image to Supabase Storage (for display/reference)
    const storageClient = createServiceClient();
    const fileExt = file.name.split(".").pop();
    const fileName = `${userId}/${Date.now()}_ocr.${fileExt}`;

    // Auto-create bucket if not exists (using service client)
    const { error: bucketError } = await storageClient.storage.createBucket("cookbook_media", {
      public: true,
    });
    // Ignore error if bucket already exists

    const { data: uploadData, error: uploadError } = await storageClient.storage
      .from("cookbook_media")
      .upload(fileName, file, {
        contentType: file.type,
        upsert: true,
      });

    if (uploadError) {
      console.error("Storage upload error:", uploadError);
      return NextResponse.json({ error: "Failed to upload image to storage" }, { status: 500 });
    }

    const { data: { publicUrl } } = storageClient.storage
      .from("cookbook_media")
      .getPublicUrl(fileName);

    // 3. Call Cloudflare Workers AI Vision Model
    const prompt = `Jsi zkušený šéfkuchař a lingvista. Tvým úkolem je extrahovat strukturovaný recept z tohoto obrázku (může být tištěný nebo psaný rukou, v češtině nebo angličtině) a přeložit jej do přirozené, profesionální češtiny.

Pravidla pro překlad a konverzi surovin:
1. PŘEKLAD SUROVIN:
   - Suroviny překládej přesně a kulinářsky správně, s citem pro českou kuchyni.
   - Nepřekládej suroviny mechanicky slovo od slova. Pokud narazíš na typické anglosaské suroviny nebo specifické názvy, přelož je jejich běžně užívaným českým kulinářským ekvivalentem:
     * "Beef Mince / minced beef" -> "mleté hovězí maso" (nikoliv hovězí mleté)
     * "Wrap" -> "wrap" nebo "tortilla" (nikoliv plněk)
     * "Tomato / Tomato Slices" -> "rajče / plátky rajčat" (nikoliv tomát)
     * "Garlic yoghurt" -> "česnekový jogurt" (nikoliv garlic yoghurt)
     * "Cumin" -> "kmín" nebo "římský kmín" (nikoliv kumin)
     * "Garlic powder" -> "sušený česnek" nebo "česnekový prášek"
     * "Onion powder" -> "sušená cibule" nebo "cibulový prášek"
     * "Paprika" -> "mletá paprika" (nikoliv špice nebo jen paprika, pokud jde o koření)
     * "Maple Syrup" -> "javorový sirup"
     * "Maria Biscuits / Maria cookies" -> "sušenky Maria"
     * "Passionfruit Pulp / Passionfruit" -> "maracujová dužina / maracuja"
     * "Greek yogurt" -> "řecký jogurt"
     * "Heavy cream" -> "smetana ke šlehání / vysokotučná smetana"
     * "Buttermilk" -> "podmáslí"
     * "Cream cheese" -> "krémový sýr / žervé"
     * "All-purpose flour" -> "hladká mouka"
     * "Self-rising flour" -> "mouka s kypřicím práškem"
     * "Cornstarch" -> "kukuřičný škrob"
     * "Powdered sugar" -> "moučkový cukr"
     * "Baking powder" -> "kypřicí prášek do pečiva"
     * "Baking soda" -> "jedlá soda"
     * "Vanilla extract" -> "vanilkový extrakt"
     * "Springform pan" -> "dortová forma (s odnímatelným okrajem)"
   - "Sugar free" přelož jako "bez cukru".
   - "Gluten free" přelož jako "bezlepkový".
   - Pokud narazíš na jinou specifickou surovinu, snaž se najít její správný název v české gastronomii.
5. MAKRA A KALORIE:
    - Pokud jsou v textu uvedeny nutriční hodnoty (kalorie/calories, bílkoviny/protein, sacharidy/carbs, tuky/fat, cukry/sugars), extrahuj je do pole 'macros'. Bílkoviny, sacharidy, tuky a cukry uveď jako čísla v gramech, kalorie v kcal. Pokud v textu nutriční hodnoty chybí, odhadni je a spočítej podle průměrných hodnot zadaných surovin a jejich množství na jednu porci! Zvláštní pozornost věnuj cukrům (sugars), které jsou součástí sacharidů (carbs) - odhadni, kolik z celkových sacharidů tvoří cukry. Nikdy nepoužívej null ani 0, pokud je to možné odhadnout.
6. POPIS A GRAMATIKA (description, title):
   - Název (title) a popis (description) must be written in flawless, natural, and correct Czech with perfect declination.
   - Vyhni se gramatickým chybám a strojovému skloňování. Příklad chyb, kterým se MUSÍŠ vyhnout:
     * "v kalorické deficitě" -> SPRÁVNĚ: "v kalorickém deficitu" (podstatné jméno "deficit" je rodu mužského, lokál jednotného čísla je "deficitu")
     * "proteinová brownie" -> SPRÁVNĚ: "proteinové brownie" (brownie je rodu středního)
     * "krémy, křehké" -> SPRÁVNĚ: "krémový, křupavý"
   - Popis by měl znít jako od profesionálního food blogera nebo kuchaře — lákavě, čtivě a bez kostrbatých vět.
2. MNOŽSTVÍ A JEDNOTKY:
   - Pokud je v originálu zlomek (např. "1 1/4 tsp", "1/2 cup"), převeď jej na desetinné číslo (1.25, 0.5) nebo ponech jako zlomek/číslo, ale udrž jednotku konzistentní!
   - NEPROVÁDĚJ zmatečné převody jednotek. Např. "1 1/4 tsp" (1,25 lžičky) -> amount: 1.25, unit: "lžička". Nepřeváděj 1.25 lžičky na "6.25 lžičky"!
   - Pokud jsou uvedeny dvě jednotky (např. "160g, 5.6oz"), upřednostni metrický systém (g, ml) a druhou jednotku ignoruj.
   - Pamatuj: "tsp" = lžička, "tbsp" = lžíce, "cup" = hrnek.
3. LOGICKÉ SEKCE SUROVIN (ingredients.section):
   - Rozděl suroviny do logických sekcí (např. "Základ", "Krém", "Na ozdobu").
   - DŮLEŽITÉ: Suroviny patřící do stejné sekce seskup do jednoho objektu s danou sekcí! Nevytvářej samostatnou sekci pro každou surovinu. Všechny suroviny, které se míchají nebo zpracovávají dohromady (např. jogurt, citronová šťáva a sůl na přípravu labneh), zařaď do jedné logické sekce (např. "Jogurtový základ").
4. POSTUP (instructions):
   - Každá věta nebo samostatný krok v postupu musí být samostatným prvkem v poli instructions s postupným číslováním (step: 1, step: 2...). Neslučuj nesouvisející kroky do jednoho dlouhého odstavce.
   - Překlad postupu musí znít přirozeně v češtině, používej rozkazovací způsob (např. "Smíchejte", "Vložte", "Zatižte", "Nechte", "Vrstvěte" - ve 2. osobě množného čísla).
   - Vyhni se strojovým překladům. Používej správné české kulinářské termíny a slovesa:
     * "Season the beef mince..." -> "Mleté hovězí maso ochuťte..." / "Okořeňte..." (nikdy ne "Ozdořete" ani "Ozdořte")
     * "Place the mince..." -> "Vložte mleté maso..." / "Přesuňte maso..." (nikdy ne "Vložte lůžkem")
     * "hot iron" -> "horká žehlička" (v kontextu nouzového vaření v hotelu)
     * "baking paper" -> "pečicí papír" (nikoliv pekáčový papír)
     * "strainer / lined strainer" -> cedník vyložený (např. papírovou utěrkou / plátýnkem)
     * "cheesecloth" -> plátýnko nebo čistá utěrka
     * "weigh it down gently" -> zlehka zatižte (např. hrnkem nebo miskou)
     * "until thick and creamy" -> dokud směs nezhoustne a nebude krásně krémová
     * "press down lightly" -> jemně stlačte / přitlačte
     * "layer with..." -> vrstvěte s... / střídavě vrstvěte s...
     * "crushed biscuits" -> rozdrcené sušenky
     * "unwrap" -> vybalte / vyjměte z plátýnka
     * "roll it up and enjoy" -> "zabalte a vychutnejte si" / "srolujte a podávejte"

Výstup musí být POUZE validní JSON objekt v tomto přesném formátu — bez jakýchkoliv markdown značek (nepoužívej \`\`\`json ani \`\`\`), bez doprovodných nebo vysvětlujících textů:
{
  "title": "Kreativní a lákavý název pokrmu v češtině",
  "description": "Lákavý popis pokrmu v češtině (2-3 věty).",
  "servings": {
    "default": 1,
    "unit": "porce"
  },
  "timing": {
    "prep_time_minutes": 15,
    "cook_time_minutes": 0,
    "total_time_minutes": 1440
  },
  "difficulty": "easy",
  "categories": ["Dezerty", "Zdravé recepty", "Rychlé recepty"],
  "macros": {
    "calories": 209,
    "protein": 17,
    "carbs": 23,
    "fat": 3,
    "sugars": 5
  },
  "ingredients": [
    {
      "section": "Těsto",
      "items": [
        { "name": "hladká mouka", "amount": 250, "unit": "g", "is_optional": false },
        { "name": "cukr krupice", "amount": 100, "unit": "g", "is_optional": false }
      ]
    },
    {
      "section": "Poleva",
      "items": [
        { "name": "javorový sirup", "amount": 20, "unit": "ml", "is_optional": false }
      ]
    }
  ],
  "instructions": [
    {
      "step": 1,
      "text": "Smíchejte mouku s cukrem.",
      "duration_seconds": null
    },
    {
      "step": 2,
      "text": "Polijte hotový koláč javorovým sirupem.",
      "duration_seconds": null
    }
  ]
}
Ujisti se, že difficulty je pouze "easy", "medium" nebo "hard". Odhadni časy přípravy (prep_time_minutes, cook_time_minutes, total_time_minutes) pokud nejsou přímo uvedené.`;

    const aiOutput = await runAIModel(model, {
      messages: [
        {
          role: "system",
          content: "Jsi zkušený šéfkuchař a lingvista. Tvým úkolem je extrahovat strukturovaný recept z obrázku a přeložit jej do přirozené, profesionální češtiny v požadovaném JSON formátu."
        },
        {
          role: "user",
          content: [
            { type: "text", text: prompt },
            { type: "image_url", image_url: { url: imageUrl } }
          ]
        }
      ],
      response_format: { type: "json_object" },
      max_tokens: 2048
    });

    console.log("AI Raw Output:", aiOutput);

    // 4. Parse the output JSON
    let recipeData;
    try {
      let cleanedText = extractAIText(aiOutput).trim();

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
    } catch (parseError) {
      console.error("Failed to parse AI JSON response:", parseError, aiOutput);
      return NextResponse.json({
        error: "Failed to parse AI response into structured recipe",
        rawOutput: aiOutput,
        mediaUrl: publicUrl
      }, { status: 422 });
    }

    if (!recipeData || (typeof recipeData === "object" && Object.keys(recipeData).length === 0)) {
      return NextResponse.json({
        error: "AI model returned an empty recipe structure. Try taking a clearer photo of the recipe details.",
        rawOutput: aiOutput,
        mediaUrl: publicUrl
      }, { status: 422 });
    }

    // Add media URLs and source metadata
    recipeData.media = {
      cover_image: publicUrl,
      gallery: [publicUrl],
      videos: []
    };
    recipeData.source = {
      type: "book_ocr",
      url: null,
      raw_input_text: `Original image stored at: ${publicUrl}`
    };

    return NextResponse.json({ recipe: recipeData });
  } catch (error: any) {
    console.error("OCR API error:", error);
    return NextResponse.json({ error: error.message || "Internal server error" }, { status: 500 });
  }
}
