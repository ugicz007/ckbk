import { NextRequest, NextResponse } from "next/server";
import { runAIModel, extractAIText } from "@/lib/cloudflare-ai";
import { createClient, createServiceClient } from "@/lib/supabase/server";

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { url, rawText, model } = await req.json();

    if (!url && !rawText) {
      return NextResponse.json({ error: "Either url or rawText is required" }, { status: 400 });
    }

    let textToAnalyze = rawText || "";
    let coverImage: string | null = null;
    let videoUrl: string | null = null;

    // If URL is provided and we don't have rawText, try to fetch the content
    if (url && !rawText) {
      console.log(`Fetching URL: ${url}`);
      try {
        const isInstagram = url.includes("instagram.com");
        
        if (isInstagram) {
          const apifyToken = process.env.APIFY_API_TOKEN;
          if (!apifyToken) {
            return NextResponse.json({
              error: "apify_token_missing",
              message: "Pro import z Instagramu je vyžadován API token pro Apify. Založ si prosím bezplatný účet na apify.com a přidej API token (APIFY_API_TOKEN) do souboru .env.local nebo nastavení Cloudflare."
            }, { status: 400 });
          }

          console.log("Calling Apify apify/instagram-scraper...");
          const apifyRes = await fetch(
            `https://api.apify.com/v2/acts/apify~instagram-scraper/run-sync-get-dataset-items?token=${apifyToken}&timeout=90`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                directUrls: [url],
                resultsType: "posts",
                resultsLimit: 1,
              }),
            }
          );

          if (!apifyRes.ok) {
            const errorText = await apifyRes.text();
            console.error("Apify API error:", apifyRes.status, errorText);
            throw new Error(`Apify scraping failed: ${apifyRes.statusText}`);
          }

          const items = await apifyRes.json() as any[];
          if (!items || items.length === 0) {
            throw new Error("Z tohoto odkazu se nepodařilo načíst žádná data. Ujisti se, že je příspěvek veřejný.");
          }

          const firstItem = items[0];

          // Extract caption from multiple possible fields
          textToAnalyze = firstItem.caption
            || firstItem.alt
            || firstItem.firstComment
            || firstItem.description
            || firstItem.text
            || "";

          // Extract media
          coverImage = firstItem.displayUrl || firstItem.thumbnailUrl || null;
          videoUrl = firstItem.videoUrl || null;

          if (!textToAnalyze || textToAnalyze.trim().length < 20) {
            throw new Error("Příspěvek nemá žádný popisek (caption), ze kterého by bylo možné vytvořit recept. Zkus vybrat jiný příspěvek nebo zadej text receptu ručně.");
          }
          console.log("Successfully fetched caption from Apify. Length:", textToAnalyze.length);
        } else {
          const response = await fetch(url, {
            headers: {
              "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
            },
          });

        if (!response.ok) {
          throw new Error(`Failed to fetch page: ${response.statusText}`);
        }

        const html = await response.text();
        
        // Simple HTML text extraction (remove scripts, styles, and tags)
        let cleanedHtml = html
          .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "")
          .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, "")
          .replace(/<[^>]+>/g, " ")
          .replace(/\s+/g, " ")
          .trim();

        // Limit length to avoid context window blowup
        textToAnalyze = cleanedHtml.substring(0, 8000);
      }
    } catch (fetchError: any) {
        console.error("Failed to fetch URL content:", fetchError);
        return NextResponse.json({
          error: "fetch_failed",
          message: `Nepodařilo se stáhnout obsah stránky: ${fetchError.message}. Zkopíruj prosím text receptu ručně.`
        }, { status: 400 });
      }
    }

    if (!textToAnalyze || textToAnalyze.trim().length === 0) {
      return NextResponse.json({ error: "No text content found to extract recipe from" }, { status: 400 });
    }

    // Call Cloudflare Workers AI Text Model to extract the recipe
    const systemPrompt = `Jsi zkušený šéfkuchař a lingvista. Tvým úkolem je extrahovat strukturovaný recept z poskytnutého textu (např. z příspěvku na Instagramu) a přeložit jej do přirozené, profesionální češtiny.

Pravidla pro překlad a konverzi surovin:
1. PŘEKLAD SUROVIN:
   - Suroviny překládej přesně a kulinářsky správně, s citem pro českou kuchyni.
   - Nepřekládej suroviny mechanicky slovo od slova. Pokud narazíš na typické anglosaské suroviny nebo specifické názvy, přelož je jejich běžně užívaným českým kulinářským ekvivalentem:
     * "Whole egg / egg" -> "celé vejce / vejce" (vejce je rodu středního, takže "celé vejce", nikoliv "celý vejce")
     * "Beef Mince / minced beef" -> "mleté hovězí maso" (nikoliv hovězí mleté)
     * "Wrap" -> "wrap" nebo "tortilla" (nikoliv plněk)
     * "Tomato / Tomato Slices" -> "rajče / plátky rajčat" (nikoliv tomát)
     * "Garlic yoghurt" -> "česnekový jogurt" (nikoliv garlic yoghurt)
     * "Cumin" -> "kmín" nebo "římský kmín" (nikoliv kumin)
     * "Garlic powder" -> "sušený česnek" nebo "česnekový prášek"
     * "Onion powder" -> "sušená cibule" nebo "cibulový prášek"
     * "Paprika" -> "mletá paprika" (nikoliv špice nebo jen paprika, pokud jde o koření)
     * "Maple Syrup" -> "javorový sirup" (nikoliv medový sirup)
     * "Maria Biscuits / Maria cookies" -> "sušenky Maria" (nikoliv bezčlánkové)
     * "Passionfruit Pulp / Passionfruit" -> "maracujová dužina / maracuja" (nikoliv fukovníková, fruktovník)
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
   - "Sugar free / Sugar-free" přelož jako "bez cukru" (např. "sirup bez cukru", nikoliv "bezcukrový javorový sirup" nebo "bezčlánkové").
   - "Gluten free" přelož jako "bezlepkový".
   - Pokud narazíš na jinou specifickou surovinu, snaž se najít její správný název v české gastronomii.
5. MAKRA A KALORIE:
    - Pokud jsou v textu uvedeny nutriční hodnoty (kalorie/calories, bílkoviny/protein, sacharidy/carbs, tuky/fat, cukry/sugars), extrahuj je do pole 'macros'. Bílkoviny, sacharidy, tuky a cukry uveď jako čísla v gramech, kalorie v kcal. Pokud v textu nutriční hodnoty chybí, odhadni je a spočítej podle průměrných hodnot zadaných surovin a jejich množství na jednu porci! Zvláštní pozornost věnuj cukrům (sugars), které jsou součástí sacharidů (carbs) - odhadni, kolik z celkových sacharidů tvoří cukry. Nikdy nepoužívej null ani 0, pokud je to možné odhadnout.
6. POPIS A GRAMATIKA (description, title):
   - Název (title) a popis (description) musí být napsány v bezchybné, přirozené a spisovné češtině s perfektním skloňováním.
   - Vyhni se gramatickým chybám a strojovému skloňování. Příklad chyb, kterým se MUSÍŠ vyhnout:
     * "v kalorické deficitě" -> SPRÁVNĚ: "v kalorickém deficitu" (podstatné jméno "deficit" je rodu mužského, lokál jednotného čísla je "deficitu")
     * "proteinová brownie" -> SPRÁVNĚ: "proteinové brownie" (brownie je rodu středního)
     * "krémy, křehké" -> SPRÁVNĚ: "krémový, křupavý"
   - Popis by měl znít jako od profesionálního food blogera nebo kuchaře — lákavě, čtivě a bez kostrbatých vět.
2. MNOŽSTVÍ A JEDNOTKY:
   - Pokud je v originálu zlomek (např. "1 1/4 tsp", "1/2 cup"), převeď jej na desetinné číslo (1.25, 0.5) nebo ponech jako zlomek/číslo, ale udrž jednotku konzistentní!
   - NEPROVÁDĚJ zmatečné převody jednotek, které by změnily význam. Např. pokud je v originálu "1 1/4 tsp" (1,25 lžičky), výstup must mít amount: 1.25 a unit: "lžička" (nebo "lžičky"). Nepřeváděj 1.25 lžičky na "6.25 lžičky"!
   - Pokud jsou uvedeny dvě jednotky (např. "160g, 5.6oz"), upřednostni metrický systém (g, ml) a druhou jednotku ignoruj.
   - Pamatuj: "tsp" = lžička, "tbsp" = lžíce, "cup" = hrnek.
3. LOGICKÉ SEKCE SUROVIN (ingredients.section):
   - Rozděl suroviny do logických sekcí (např. "Základ", "Krém", "Na ozdobu", nebo prostě "Hlavní jídlo").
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
     * "undercook / slightly undercook" -> "nedopečte / nechte lehce nedopečený / nedovařený" (nikdy nepřekládej jako "prochladnout" nebo "ochladit")
     * "microwave safe bowl / ramekin" -> "miska vhodná do mikrovlnné trouby / zapékací miska"
     * "microwave for..." -> "ohřívejte v mikrovlnné troubě / mikrovlňte po dobu..." (nikdy ne "mikrovlnou troubou zahřejte")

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

    const selectedModel = model || "@cf/meta/llama-3.1-70b-instruct";
    const aiOutput = await runAIModel(selectedModel, {
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: `Extract recipe from this text:\n\n${textToAnalyze}` }
      ],
      response_format: { type: "json_object" },
      max_tokens: 2048
    });

    console.log("AI Raw Output (URL/Text):", aiOutput);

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
        rawOutput: aiOutput
      }, { status: 422 });
    }

    if (!recipeData || (typeof recipeData === "object" && Object.keys(recipeData).length === 0)) {
      return NextResponse.json({
        error: "AI model returned an empty recipe structure.",
        rawOutput: aiOutput
      }, { status: 422 });
    }

    let finalCoverImage = coverImage;
    if (coverImage && (coverImage.startsWith("http://") || coverImage.startsWith("https://"))) {
      try {
        console.log(`Downloading external cover image: ${coverImage}`);
        const imgRes = await fetch(coverImage);
        if (imgRes.ok) {
          const contentType = imgRes.headers.get("content-type") || "image/jpeg";
          const blob = await imgRes.blob();
          
          const supabase = createServiceClient();
          const fileExt = contentType.split("/").pop() || "jpg";
          const fileName = `imported/${Date.now()}_imported.${fileExt}`;
          
          await supabase.storage.createBucket("cookbook_media", {
            public: true,
          });

          const { data: uploadData, error: uploadError } = await supabase.storage
            .from("cookbook_media")
            .upload(fileName, blob, {
              contentType,
              upsert: true,
            });

          if (!uploadError) {
            const { data: { publicUrl } } = supabase.storage
              .from("cookbook_media")
              .getPublicUrl(fileName);
            finalCoverImage = publicUrl;
            console.log(`Successfully uploaded imported image to Supabase: ${finalCoverImage}`);
          } else {
            console.error("Failed to upload imported image to Supabase:", uploadError);
          }
        }
      } catch (err) {
        console.error("Error downloading/saving cover image:", err);
      }
    }

    // Add source metadata
    recipeData.source = {
      type: url ? (url.includes("instagram.com") ? "instagram_reel" : "url") : "manual",
      url: url || null,
      raw_input_text: textToAnalyze.substring(0, 1000)
    };
    recipeData.media = {
      cover_image: finalCoverImage || null,
      gallery: finalCoverImage ? [finalCoverImage] : [],
      videos: videoUrl ? [videoUrl] : []
    };

    return NextResponse.json({ recipe: recipeData });
  } catch (error: any) {
    console.error("URL Import API error:", error);
    return NextResponse.json({ error: error.message || "Internal server error" }, { status: 500 });
  }
}
