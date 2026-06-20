# ckbk — Chytrá online kuchařka

Česká kuchařka s AI asistentem, OCR z fotek, importem z URL/Instagramu, sdílením receptů a cooking modem.

- **Produkce:** [https://ckbk.jindrich-augusta.workers.dev](https://ckbk.jindrich-augusta.workers.dev)
- **Dev port:** `3006` (viz `D:\_Aplikace\PORTS.md`)

## Stack

- Next.js 16 (App Router) + React 19
- Supabase (auth, Postgres, storage)
- Cloudflare Workers AI (OpenNext adapter)
- Tailwind CSS v4

## Lokální vývoj

```bash
cp env.local.example .env.local
# doplň Supabase klíče a v Supabase nastav redirect http://localhost:3006/auth/callback

npm install
npm run dev
```

Aplikace běží na [http://localhost:3006](http://localhost:3006).

## Deploy (Cloudflare Workers)

```bash
npm run deploy
```

Build pipeline: `next build` → OpenNext Cloudflare → Wrangler deploy na worker `ckbk`.

## Skripty

| Příkaz | Popis |
|--------|--------|
| `npm run dev` | Dev server na portu 3006 |
| `npm run build` | Produkční build |
| `npm run deploy` | Build + deploy na Cloudflare |
| `npm run preview` | Lokální preview Cloudflare workeru |
| `npx playwright test` | E2E smoke testy (default: produkční URL) |

## Sémantické vyhledávání

Recepty se indexují do Supabase (`pgvector`, 1024 dim) pomocí Cloudflare `@cf/baai/bge-m3`. Při uložení/úpravě se generuje embedding; dashboard při vyhledávání volá `/api/recipes/search`. Chybějící indexy doplní `/api/recipes/reindex` (automaticky při načtení dashboardu).

Migrace: `supabase/migrations/20260620100000_cookbook_semantic_search.sql`

## Struktura

- `src/app/` — routes a API (`/api/recipes/*`)
- `src/components/` — Dashboard, RecipeDetail
- `src/lib/` — DB, Cloudflare AI, parsování receptů (`recipe-text.ts`), embeddings (`recipe-embeddings.ts`)
- `supabase/migrations/` — schéma `cookbook_*` tabulek
