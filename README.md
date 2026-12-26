# Card Assist

Compare Indian credit cards and see what each one is actually worth **for your
spending, after fees** — not just which one advertises the biggest number.

🔗 **Live**: [rajat19.github.io/card-assist](https://rajat19.github.io/card-assist/)

## How it works

A static React app. All card data ships in the bundle as JSON, so there is no
database and no backend at runtime.

```
bank card pages
      │  discover-cards.ts   (read each bank's card index — no API key)
      ▼
  pending stubs  ──────────►  hidden from the app until enriched
      │  scrape-cards.ts     (Playwright + Gemini extraction, batched)
      ▼
  src/data/cards/*.json
      │  normalize-cards.ts  (canonical categories, unknown-vs-zero fees)
      │  validate-cards.ts   (schema + reward-maths gate, runs in CI)
      ▼
  the app  ──────────────────►  deterministic ranking, AI only explains
```

### Ranking is deterministic

`benefit.value` is not one unit: it's a percentage for cashback but *points per
₹100* for reward points. "20 points per ₹100" is worth about 4%, not 20%, so
[`src/lib/rewardValue.ts`](src/lib/rewardValue.ts) converts everything to one
comparable number — effective return as a percentage of spend — before anything
is sorted or compared.

Enter your monthly spends and [`src/lib/netValue.ts`](src/lib/netValue.ts)
estimates the annual value of each card: rewards earned (respecting published
caps) minus the fee you'd actually pay (respecting spend-based waivers). Cards
are then ranked on that. The Gemini call only re-ranks a shortlist and writes the
explanation — it never does the arithmetic.

### `null` is not zero

A fee of `0` is a claim that the charge is nil ("Lifetime Free", "zero forex
markup"). A fee of `null` means the bank's page didn't state it. The UI renders
those differently — "Lifetime Free" vs "Not listed" — because conflating them
told people a card was free when it wasn't. The scraper is instructed never to
guess a `0`, and `normalize-cards.ts` converts hedged zeros ("not specified,
assumed 0") to `null`.

## Tech Stack

- **Frontend** — React, TypeScript, Vite, Tailwind CSS, shadcn/ui
- **Search** — Fuse.js keyword search; optional Gemini re-ranking via Firebase AI Logic
- **Data pipeline** — Playwright + Gemini, run from GitHub Actions into a review PR
- **CI/CD** — GitHub Actions → GitHub Pages

## Getting Started

```sh
git clone https://github.com/rajat19/card-assist.git
cd card-assist
npm install
npm run dev
```

Run the checks CI runs on every PR (CI also runs `npm run build` and reports coverage):

```bash
npm run check
```

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start dev server |
| `npm run build` | Production build, then static card pages + sitemap (`scripts/prerender.ts`) |
| `npm run check` | Typecheck (app + `scripts/`) + lint + data validation + tests |
| `npm test` | Unit and component tests (reward maths, net value, taxonomy, shipped data, card list) |
| `npm run test:coverage` | Tests with a v8 coverage report in `coverage/` |
| `npm run validate:cards` | Fail on invalid card data; warn on stale or capless entries |
| `npm run normalize:cards` | Canonicalise categories, fix unknown-vs-zero fees |
| `npm run discover:cards` | Find cards we don't have yet from bank card indexes |
| `npm run import:open-data` | Merge two CC BY 4.0 datasets (see [Open data](#open-data)); no API key |
| `npm run scrape:cards` | Fill in card details via Gemini (needs `GEMINI_API_KEY`) |
| `npm run add:card` | Add a single card by URL |

## Data coverage

| | |
|---|---|
| Published cards | 288 across 13 banks (35 from bank pages, 253 from open data) |
| Discovered, awaiting a scrape | 123 across 11 banks |

Widening coverage is a two-step process, and only the second step needs an API
key:

```bash
npm run discover:cards
```

reads each bank's own credit-card index and writes anything new as a
`status: "pending"` stub holding only its name and URL. Pending stubs are
excluded from the app — a card with no verified rates is never shown.

```bash
GEMINI_API_KEY=… npm run scrape:cards -- --pending-only --limit=20
```

fills stubs in, promoting them to `published` once they have real benefits. Work
through the backlog in batches; running the **Update Card Data** workflow opens a
reviewable PR instead.

Two sources currently need attention: `yesbank.in` times out under headless
Chromium, and `bobcard.co.in` refuses the fetch. Both are reported as failed
sources rather than silently skipped.

## Open data

Card data is partly imported from two openly licensed datasets, both **CC BY 4.0**:

- [CardAdvisor — India Credit Card Facts](https://cardadvisor.in/data) (static `/data/*.json` only; its `/api/` is disallowed by robots.txt)
- [india-credit-card-benefits](https://github.com/technomadindie/india-credit-card-benefits) (data under CC BY 4.0, code MIT)

```bash
npm run import:open-data -- --dry-run   # report only
npm run import:open-data                # merge into src/data/cards/*.json
```

Bank-sourced data stays primary. A card we don't have is added (`dataSource: "open-data"`,
`published` if it has benefits, else `pending`). On a card we have, only `null`/missing fields
are filled. A value that **disagrees** with ours is never overwritten: it is listed in
`reports/open-data-review.md` (gitignored; also uploaded as a workflow artifact), with fees
compared within ₹1 and forex within 0.05, and "ours 0, theirs > 0" flagged as a probable
null→0 scrape bug. Values the import wrote are recorded in `openData.filled`, so a weekly refresh
updates them only while a bank scrape hasn't since changed them. Cards that name no per-card bank page
carry `openData.placeholderLink` and are skipped by the scraper.

Issuers without a bank file (Amex, Standard Chartered, PNB, Bandhan, Canara, …) are reported, not
imported. The import runs weekly in **Update Card Data**, before the scrape. See
[docs/research/alternative-sources.md](docs/research/alternative-sources.md) for why these sources
and why aggregator sites are not used.

Attribution: the app footer and card details credit both datasets. Please keep it when forking.

## Card data model

`src/data/cards/<bank>.json`, validated by
[`src/lib/cardSchema.ts`](src/lib/cardSchema.ts):

```ts
{
  name: string
  bankName: Bank                  // enum — unknown issuers fail validation
  cardType: 'premium' | 'regular' | 'entry' | 'cobrand'
  networks?: ('Visa' | 'Mastercard' | 'RuPay' | ...)[]
  description?: string
  benefits: {
    category: Category            // canonical only; synonyms map via lib/categories
    type: 'cashback' | 'reward_points' | 'miles' | 'discount' | ...
    value: number                 // percent, or points/miles per ₹100
    description?: string
    conditions?: string
    capPerMonthInr?: number | null // caps feed the net-value estimate
    capPerYearInr?: number | null
    minTxnInr?: number | null
  }[]
  perks?: { category: Category; title: string; description?: string }[]
  feesAndCharges: {
    annual | joining | cashWithdrawal | forex | fuelTransaction: {
      value: number | null        // null = not published. Never render as free.
      type: 'fixed' | 'percentage'
      description?: string
    }
    annualFeeWaiver?: { minAnnualSpendInr: number | null; description?: string }
  }
  lounge?: { domestic?: { quantity, precondition }; international?: {...} }
  link: string
  updatedAt?: 'YYYY-MM-DD'        // drives the staleness warning in the UI
  dataSource?: 'manual' | 'scraped' | 'open-data'
  openData?: { sources: { name, url, license, snapshot }[]; filled?: Record<string, number>; placeholderLink?: boolean }
  status?: 'published' | 'pending'
}
```

Adding a category means adding it to `CATEGORIES` in
[`src/lib/categories.ts`](src/lib/categories.ts) (or mapping it as an alias) —
validation rejects anything else, which is what keeps "Grocery" and "Groceries"
from both existing.

## AI setup

Ranking uses Firebase AI Logic (Gemini 2.5 Flash) from the browser, loaded
lazily so it costs nothing until someone turns AI search on. If the call fails,
the app falls back to deterministic rate-based ranking **and says so** in the UI.

Firebase config lives in [`src/lib/firebase.ts`](src/lib/firebase.ts) with
`VITE_FIREBASE_*` overrides — see `.env.example`. Those values are public by
design; they identify the project rather than authorise anything.

> **Before relying on this in production**, enable [Firebase App
> Check](https://firebase.google.com/docs/app-check) on the project. Without it,
> anyone holding the public config can call the Gemini endpoint on your billing
> account.

The scraper needs its own server-side key:

```sh
GEMINI_API_KEY=… npm run scrape:cards
```

In CI it comes from the `GEMINI_API_KEY` repository secret.

## Deployment

Pushes to `main` run typecheck, lint, data validation and tests, then build and
deploy to GitHub Pages. Pull requests run the same checks without deploying.

`npm run build` is `vite build` followed by `scripts/prerender.ts`, which writes
static HTML that GitHub Pages serves with HTTP 200, so crawlers and link
previews see real content without running JS:

- `dist/cards/<slug>/index.html` for every published card, with title, meta
  description, canonical URL, Open Graph tags, JSON-LD (`FinancialProduct`) and
  the key facts as plain HTML. The SPA bundle takes over once it loads.
- `dist/sitemap.xml` and `dist/robots.txt`. On a project page
  (`<user>.github.io/card-assist/`) crawlers only read `robots.txt` at the
  domain root, so submit the sitemap in Search Console directly.

Card URLs are `/card-assist/cards/<slug>/`. The slug comes from the card name
(`src/lib/slug.ts`), so renaming a card changes its URL. A unit test fails on
any slug collision. The list view keeps sort, search and filters in the query
string, so a filtered view can be shared.

`public/404.html` only handles paths that have no static file. It bounces to the
app, which restores the URL and shows the not-found page.
