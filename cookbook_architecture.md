# Návrh Architektury: Online Kuchařka

Tento dokument obsahuje komplexní technický a produktový návrh pro aplikaci **Online Kuchařka**. Návrh se zaměřuje na moderní bezserverovou (serverless) infrastrukturu, využití multimodální umělé inteligence pro digitalizaci receptů a udržitelný obchodní model založený na předplatném.

---

## 1. Datová struktura receptu

Pro zajištění konzistence, snadného vyhledávání podle surovin a flexibility při úpravách je klíčové mít recepty uložené v přísně strukturované podobě (např. JSON v databázi).

Níže je navržená optimální struktura, která pokrývá jak naskenované tištěné/ručně psané knihy, tak importy z internetu:

```json
{
  "id": "recipe_uuid_12345",
  "title": "Jemný tvarohový koláč s cottage sýrem",
  "description": "Rychlý a zdravý koláč s vysokým obsahem bílkovin, inspirovaný tradičním cheesecake.",
  "source": {
    "type": "instagram_reel | url | book_ocr | manual",
    "url": "https://www.instagram.com/reel/example",
    "raw_input_text": "Text vytažený z OCR nebo popisku videa pro případnou zpětnou kontrolu"
  },
  "servings": {
    "default": 8,
    "unit": "porcí"
  },
  "timing": {
    "prep_time_minutes": 15,
    "cook_time_minutes": 45,
    "total_time_minutes": 60
  },
  "difficulty": "easy | medium | hard",
  "categories": ["sladké", "dezerty", "low-carb", "bílkoviny"],
  "ingredients": [
    {
      "section": "Těsto",
      "items": [
        {
          "name": "ovesné vločky",
          "amount": 150,
          "unit": "g",
          "alternatives": ["špaldová mouka", "mleté mandle"],
          "is_optional": false
        },
        {
          "name": "máslo",
          "amount": 50,
          "unit": "g",
          "alternatives": ["kokosový olej"],
          "is_optional": false
        }
      ]
    },
    {
      "section": "Náplň",
      "items": [
        {
          "name": "tvaroh (polotučný)",
          "amount": 250,
          "unit": "g",
          "alternatives": ["ricotta"],
          "is_optional": false
        },
        {
          "name": "cottage cheese",
          "amount": 200,
          "unit": "g",
          "alternatives": ["palouček", "cream cheese"],
          "is_optional": false
        },
        {
          "name": "med nebo sladidlo",
          "amount": 3,
          "unit": "lžíce",
          "alternatives": ["erythritol", "javorový sirup"],
          "is_optional": true
        }
      ]
    }
  ],
  "instructions": [
    {
      "step": 1,
      "text": "Rozmixujte ovesné vločky a smíchejte je s rozpuštěným máslem. Vtlačte do formy.",
      "duration_seconds": 300,
      "media_url": "https://cdn.kucharka.cz/media/step_1.jpg"
    },
    {
      "step": 2,
      "text": "Smíchejte tvaroh, cottage cheese a med dohladka. Nalijte na korpus.",
      "duration_seconds": 180,
      "media_url": "https://cdn.kucharka.cz/media/step_2.mp4"
    },
    {
      "step": 3,
      "text": "Pečte v předehřáté troubě na 180 °C po dobu 45 minut, dokud okraje nezezlátnou.",
      "duration_seconds": 2700,
      "media_url": null
    }
  ],
  "media": {
    "cover_image": "https://cdn.kucharka.cz/media/cover.jpg",
    "gallery": [
      "https://cdn.kucharka.cz/media/photo1.jpg"
    ],
    "videos": [
      "https://cdn.kucharka.cz/media/recipe_video.mp4"
    ]
  },
  "access": {
    "owner_id": "user_111",
    "editors": ["user_222"],
    "readers": ["user_333"],
    "is_public": false
  },
  "created_at": "2026-06-18T15:19:18Z",
  "updated_at": "2026-06-18T15:19:18Z"
}
```

---

## 2. Architektura a Infrastruktura (Cloudflare Stack)

Volba **Cloudflare Pages** je pro tento projekt **vynikající**. Umožňuje extrémně rychlé načítání, celosvětovou distribuci (edge network), minimální provozní náklady a nulové starosti se správou serverů (No-Ops).

Pro kompletní aplikaci doporučuji následující infrastrukturu v rámci ekosystému Cloudflare a doplňkových služeb:

```mermaid
graph TD
    User([Uživatel / Prohlížeč]) -->|HTTPS| CF_Pages[Cloudflare Pages<br/>Frontend: Next.js / React]
    CF_Pages -->|API požadavky| CF_Workers[Cloudflare Workers<br/>Serverless Backend / API]
    
    CF_Workers -->|Ověření předplatného & Auth| Supabase_Auth[Supabase Auth / Clerk]
    CF_Workers -->|Uložení fotek & videí| CF_R2[Cloudflare R2<br/>Object Storage - bez poplatků za přenos dat]
    CF_Workers -->|Ukládání receptů a uživatelů| CF_D1[(Cloudflare D1 / Supabase DB)]
    CF_Workers -->|Zpracování plateb| Stripe[Stripe API]
    CF_Workers -->|AI dotazy & OCR| Gemini_API[Google Gemini API]
```

### Detaily komponent infrastruktury:

1. **Cloudflare Pages (Frontend)**
   - Vhodné pro moderní frameworky jako **Next.js (v App Router módu na edge)**, **Remix**, nebo **Astro + Svelte/React**.
   - Zajišťuje skvělé SEO, rychlé načítání statických stránek a dynamické vykreslování na serveru přímo na okraji sítě (edge rendering).

2. **Cloudflare Workers (Backend / Serverless API)**
   - Stará se o business logiku (importy receptů, autorizace uživatelů, správa přístupových práv, integrace AI a plateb).
   - Fungují bleskově (studený start v řádu milisekund) a mají velmi štědrý bezplatný tarif.

3. **Cloudflare R2 (Úložiště médií - Fotky a Videa)**
   - Plnohodnotná alternativa k AWS S3.
   - **Klíčová výhoda:** **Nulové poplatky za stahování dat (egress fees)**. Pro aplikaci s množstvím videí a fotek jídel ušetří obrovské peníze oproti jiným cloudům.

4. **Databáze (Cloudflare D1 vs. Supabase PostgreSQL)**
   - *Možnost A (100% Cloudflare):* **Cloudflare D1** – nativní SQL (SQLite) databáze přímo v ekosystému. Skvělá pro jednoduchost a rychlost na edge.
   - *Možnost B (Doporučená):* **Supabase (PostgreSQL)** – nabízí vestavěný systém přístupových práv (Row Level Security - RLS), který perfektně řeší požadavek na úrovně přístupu (editoři vs. čtenáři) bez nutnosti psát složitou logiku v API.

5. **Stripe (Monetizace)**
   - Standard pro správu předplatného. Vše běží na straně Stripe (klientský portál pro správu karet a předplatného), což minimalizuje nutnost ukládat citlivé platební údaje.

---

## 3. Integrace AI & OCR (Multimodální zpracování)

Pro digitalizaci receptů a vyhledávání/generování receptů je ideální zapojit **Google Gemini API** (konkrétně modely rodiny **Gemini 2.5 Flash** / **Gemini 1.5 Flash**).

### A. Digitalizace tištěných a ručně psaných receptů (OCR)
Tradiční OCR (např. Tesseract) selhává u rukopisu a složitého formátování knih. Gemini je **nativně multimodální** model – vidí obrázek jako celek a chápe kontext.

*   **Jak to funguje:**
    1. Uživatel vyfotí recept (telefonem přímo do aplikace).
    2. Obrázek se nahraje do Cloudflare R2 a jeho binární data (nebo URL) se pošlou přes Cloudflare Worker na Gemini API.
    3. System Prompt instruuje model, aby analyzoval text (i ručně psaný), identifikoval ingredience, množství, jednotky a kroky postupu a vrátil výsledek striktně v definovaném JSON formátu (viz sekce 1).

### B. Import z URL a Instagram Reels
Sociální sítě jsou plné receptů, ale často chybí přehledný postup.

*   **URL klasických webů:** Worker stáhne HTML obsah (či jeho textovou část) a předloží ho Gemini k extrakci do JSON.
*   **Instagram Reels:**
    1. Aplikace získá odkaz na Reel.
    2. Pomocí scraperu (nebo API) získá popisek (caption) příspěvku.
    3. Pokud je dostupný přepis mluveného slova (transkript), stáhne se také.
    4. Gemini z těchto textových dat (která bývají chaotická a plná emodži) vytáhne strukturovaný recept, doplní chybějící kroky a zařadí ho do databáze.

### C. Vyhledávání podle surovin a AI Asistent
Uživatel zadá: *"Chci něco sladkého z cottage cheese a tvarohu."*

1.  **Sémantické vyhledávání (Vektorová databáze / RAG):**
    *   Suroviny a recepty se převedou na vektory (embeddings) pomocí embedding modelu.
    *   Systém prohledá vlastní databázi uživatele a najde nejbližší shody (např. existující recepty obsahující tyto suroviny).
2.  **AI generování alternativ:**
    *   Pokud uživatel nemá v databázi vhodný recept, nebo chce něco nového, API pošle dotaz na Gemini: *"Navrhni 3 alternativní recepty na sladké jídlo z cottage a tvarohu."*
    *   Gemini vrátí 3 recepty v JSON struktuře.
    *   Uživatel si je prohlédne v minimalistickém UI, klikne na "Upravit", doladí detaily a jedním kliknutím uloží do své kuchařky.

---

## 4. Monetizace: Předplatné vs. API náklady

Aby aplikace fungovala za **předplatné** a uživatelé neplatili za jednotlivé API volání (a zároveň abyste vy nedopláceli na zneužívání AI), je nutné implementovat **backendovou proxy s kontrolou limitů (Rate Limiting)**.

> [!CAUTION]
> **Nikdy nevolte Gemini API přímo z klientské aplikace (frontendu).** Uživatel by mohl ukrást váš API klíč a generovat náklady na váš účet. Všechny AI požadavky musí procházet přes Cloudflare Worker.

### Strategie pro řízení nákladů a ochranu API:

1.  **Brána předplatného (Stripe Integration):**
    *   Cloudflare Worker před odesláním dotazu na Gemini zkontroluje v databázi (nebo cache) stav předplatného daného uživatele (aktivní/neaktivní).
    *   Pokud uživatel nemá zaplaceno, požadavek na AI se zamítne.

2.  **Měsíční / Denní Kóty (Quotas):**
    *   Zaveďte limity na náročné operace (např. *Tarif BASIC* = max. 30 AI importů/OCR za měsíc, *Tarif PREMIUM* = 150 za měsíc).
    *   Ukládejte počet spotřebovaných "AI kreditů" u profilu uživatele v databázi.

3.  **Cachování výsledků:**
    *   Pokud uživatel importuje recept z veřejné URL (např. populární recept na internetu), uložte strukturovaný výsledek do globální cache.
    *   Pokud se jiný uživatel pokusí importovat stejnou URL, vrátíte mu již hotový JSON z databáze a neutratíte ani cent za volání AI API.

4.  **Výběr efektivního modelu:**
    *   Pro OCR a běžné vyhledávání/úpravy používejte model **Gemini 2.5 Flash**. Je extrémně levný (zlomek ceny oproti Gemini Pro), velmi rychlý a pro tyto úkoly plně dostačující.

---

## 5. Minimalistický Strukturovaný Design

Moderní kuchařka vyžaduje čistý vzhled, kde vizuální stránku tvoří samotné fotky jídla a text je maximálně čitelný při vaření.

### Klíčové principy UI/UX:
*   **Režim vaření (Cooking Mode):** Tlačítko, které zvětší písmo instrukcí na celou obrazovku, zabrání zhasnutí displeje telefonu/tabletu a umožní odškrtávat hotové kroky.
*   **Čistá typografie:** Použití moderních bezpatkových písem (např. *Inter* nebo *Outfit*) s dostatečným kontrastem a mezerami (line-height).
*   **Chytré škálování porcí:** Uživatel zadá, že chce recept pro 5 lidí místo 8, a aplikace automaticky přepočítá gramáže všech ingrediencí.
*   **Rychlé filtry:** Boční panel nebo horní lišta s rychlým výběrem ("Sladké", "Rychlovky do 30 min", "Bez lepku").

---

## Další kroky k realizaci

Chcete-li přejít k realizaci, doporučuji začít s **MVP (Minimum Viable Product)**:
1.  Založit projekt v **Next.js** a nasadit jej na **Cloudflare Pages**.
2.  Propojit s databází **Supabase** (pro rychlé nastavení Auth a práv pro čtenáře/editory).
3.  Vytvořit jednoduchý Cloudflare Worker, který přijme obrázek a přes Gemini API vrátí strukturovaný recept.
4.  Přidat Stripe pro testovací platby.
