const fs = require('fs');

// Simple env loader
const envContent = fs.readFileSync('.env.local', 'utf8');
const accountIdMatch = envContent.match(/CLOUDFLARE_ACCOUNT_ID=([^\r\n]+)/);
const apiTokenMatch = envContent.match(/CLOUDFLARE_AI_TOKEN=([^\r\n]+)/);

process.env.CLOUDFLARE_ACCOUNT_ID = accountIdMatch ? accountIdMatch[1].trim() : '';
process.env.CLOUDFLARE_AI_TOKEN = apiTokenMatch ? apiTokenMatch[1].trim() : '';

const textToAnalyze = `This is the weirdest cooking technique I’ve ever tried but it actually worked. If I was staying in a hotel that didn’t have a kitchen. I would probably do this if I was desperate. 😂

👨🍳 Ingredients, 1 serve
✅ Extra Lean Beef Mince, 200g, 7oz
✅ High Protein Wrap, 1
✅ Tomato Slices, 2
✅ Red Onion, sliced, 30g, 1oz
✅ Fresh Herbs (Parsley or Coriander), handful
✅ High Protein Garlic Yoghurt Sauce, 50g, 1.8oz

👉 Method

1. Season the beef mince with garlic powder, paprika, cumin, salt and pepper.
2. Place the mince between two sheets of baking paper and roll it out into a thin layer.
3. Cook using a hot iron over the baking paper or bake in the oven until browned and cooked through.
4. Fill the wrap with the cooked beef, tomato, red onion, herbs and garlic yoghurt sauce.
5. Roll it up and enjoy.`;

const systemPrompt = `Jsi zkušený šéfkuchař a lingvista. Tvým úkolem je extrahovat strukturovaný recept z poskytnutého textu (např. z příspěvku na Instagramu) a přeložit jej do přirozené, profesionální češtiny.

Pravidla pro překlad a konverzi surovin:
1. PŘEKLAD SUROVIN:
   - Suroviny překládej přesně a kulinářsky správně, s citem pro českou kuchyni.
   - Nepřekládej suroviny mechanicky slovo od slova. Pokud narazíš na typické anglosaské suroviny nebo specifické názvy, přelož je jejich běžně užívaným českým kulinářským ekvivalentem:
     * "Beef Mince / minced beef" -> "mleté hovězí maso" (nikoliv hovězí mleté)
     * "Wrap" -> "wrap" nebo "tortilla" (nikoliv plněk)
     * "Tomato" -> "rajče" (nikoliv tomát)
     * "Garlic yoghurt" -> "česnekový jogurt"
     * "Maple Syrup" -> "javorový sirup"
     * "Maria Biscuits / Maria cookies" -> "sušenky Maria"
     * "Passionfruit Pulp / Passionfruit" -> "maracujová dužina"
   - "Sugar free" přelož jako "bez cukru".
   - "Gluten free" přelož jako "bezlepkový".
2. MNOŽSTVÍ A JEDNOTKY:
   - Pokud je v originálu zlomek (např. "1 1/4 tsp", "1/2 cup"), převeď jej na desetinné číslo (1.25, 0.5) nebo ponech jako zlomek/číslo, ale udrž jednotku konzistentní!
   - NEPROVÁDĚJ zmatečné převody jednotek, které by změnily význam. Např. pokud je v originálu "1 1/4 tsp" (1,25 lžičky), výstup musí mít amount: 1.25 a unit: "lžička" (nebo "lžičky"). Nepřeváděj 1.25 lžičky na "6.25 lžičky"!
   - Pokud jsou uvedeny dvě jednotky (např. "160g, 5.6oz"), upřednostni metrický systém (g, ml) a druhou jednotku ignoruj.
   - Pamatuj: "tsp" = lžička, "tbsp" = lžíce, "cup" = hrnek.
3. LOGICKÉ SEKCE SUROVIN (ingredients.section):
   - Rozděl suroviny do logických sekcí (např. "Základ", "Omáčka", "Na ozdobu").
   - DŮLEŽITÉ: Suroviny patřící do stejné sekce seskup do jednoho objektu s danou sekcí! Nevytvářej samostatnou sekci pro každou surovinu. Všechny suroviny, které se míchají nebo zpracovávají dohromady, zařaď do jedné logické sekce.
4. POSTUP (instructions):
   - Každá věta nebo samostatný krok v postupu musí být samostatným prvkem v poli instructions s postupným číslováním (step: 1, step: 2...). Neslučuj nesouvisející kroky do jednoho dlouhého odstavce.
   - Překlad postupu musí znít přirozeně v češtině, používej rozkazovací způsob (např. "Smíchejte", "Vložte", "Zatižte", "Nechte", "Vrstvěte" - ve 2. osobě množného čísla).
   - Vyhni se strojovým překladům. Používej správné české kulinářské termíny a slovesa:
     * "Season the beef mince..." -> "Mleté hovězí maso ochuťte..." / "Okořeňte..." (nikdy ne "Ozdořete")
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
5. MAKRA A KALORIE:
   - Pokud jsou v textu uvedeny nutriční hodnoty (kalorie/calories, bílkoviny/protein, sacharidy/carbs, tuky/fat), extrahuj je do pole 'macros'. Bílkoviny, sacharidy a tuky uveď jako čísla v gramech, kalorie v kcal. Pokud v textu nutriční hodnoty chybí, odhadni je podle surovin nebo použij null.
6. POPIS A GRAMATIKA (description, title):
   - Název (title) a popis (description) musí být napsány v bezchybné, přirozené a spisovné češtině s perfektním skloňováním.
   - Vyhni se gramatickým chybám a strojovému skloňování. Příklad chyb, kterým se MUSÍŠ vyhnout:
     * "v kalorické deficitě" -> SPRÁVNĚ: "v kalorickém deficitu" (podstatné jméno "deficit" je rodu mužského, lokál jednotného čísla je "deficitu")
     * "proteinová brownie" -> SPRÁVNĚ: "proteinové brownie" (brownie je rodu středního)
     * "krémy, křehké" -> SPRÁVNĚ: "krémový, křupavý"
   - Popis by měl znít jako od profesionálního food blogera nebo kuchaře — lákavě, čtivě a bez kostrbatých vět.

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
    "fat": 3
  },
  "ingredients": [
    {
      "section": "Těsto",
      "items": [
        { "name": "hladká mouka", "amount": 250, "unit": "g", "is_optional": false },
        { "name": "cukr krupice", "amount": 100, "unit": "g", "is_optional": false }
      ]
    }
  ],
  "instructions": [
    {
      "step": 1,
      "text": "Smíchejte mouku s cukrem.",
      "duration_seconds": null
    }
  ]
}
Ujisti se, že difficulty je pouze "easy", "medium" nebo "hard". Odhadni časy přípravy (prep_time_minutes, cook_time_minutes, total_time_minutes) pokud nejsou přímo uvedené.`;

async function testModel(modelName) {
  console.log(`\n=========================================\nTesting model: ${modelName}`);
  const url = `https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}/ai/run/${modelName}`;
  
  try {
    const start = Date.now();
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.CLOUDFLARE_AI_TOKEN}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: `Extract recipe from this text:\n\n${textToAnalyze}` }
        ],
        response_format: { type: 'json_object' },
        max_tokens: 1536
      })
    });
    
    console.log('Status:', res.status, `(took ${Date.now() - start}ms)`);
    const json = await res.json();
    if (json.result && json.result.response) {
      console.log('Response:', json.result.response);
    } else if (json.result && json.result.choices) {
      console.log('Response content:', json.result.choices[0]?.message?.content);
    } else {
      console.log('Raw JSON:', JSON.stringify(json, null, 2));
    }
  } catch (err) {
    console.error('Test Failed for model:', modelName, err.message);
  }
}

async function runTests() {
  const models = [
    '@cf/meta/llama-3.1-70b-instruct',
    '@cf/meta-llama/llama-3.1-70b-instruct',
    '@cf/qwen/qwen1.5-14b-chat',
    '@cf/mistral/mistral-7b-instruct-v0.2',
    '@cf/meta/llama-3.2-11b-vision-instruct'
  ];
  
  for (const model of models) {
    await testModel(model);
  }
}

runTests();
