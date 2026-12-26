# Card data sources and extraction reliability

Research only. No scripts or data were changed. Probes were read-only: `curl` with an honest UA
(`card-assist-research/0.1`), `robots.txt`, sitemaps, one HTML page per check, 2–5 s apart. Nothing
here bypasses bot protection, rotates identities, or disables TLS verification.

**Scope limits (read these first)**
- "ToS/robots status" below is **robots.txt only**. I did not read any bank's Terms of Use. Have someone
  check those before putting any source into the weekly CI job.
- Chromium cannot launch in my sandbox, so I could not measure real `innerText` lengths. The 15k-cap
  numbers use static HTML (§3), which over-counts hidden accordion text. The direction is clear; the exact
  offsets are upper bounds.
- Yes Bank was unreachable from here on every path (curl, WebFetch, both hostnames). Everything for Yes
  Bank marked **unverified** comes from search-result snippets, not from a fetch I made.

---

## 0. Cross-cutting finding: the banks moved to `.bank.in`

Every bank except SBI Card redirects its old domain to `<bank>.bank.in` (`axisbank.com` → `axis.bank.in`,
`federalbank.co.in` → `federal.bank.in`, etc.). Their robots.txt and sitemaps now live on the new hosts.
Consequences for this repo:

| Where | Problem |
|---|---|
| `src/data/cards/*.json` | Most `link`s still use old hosts: idfc-first 29/29, indusind 28/40, icici 26/38, hsbc 7/7, kotak 6/6, rbl 4/4. |
| `scripts/discover-cards.ts:114-121` `urlKey` | Key includes host, so `icicibank.com/…` and `icici.bank.in/…` are different keys. ICICI already has both hosts on file. Dedupe falls back to name-only (line 296-299). |
| `scripts/scrape-config.ts:55,56,58,60` `BANK_URL_PATTERNS` | **No match** for `idfcfirst.bank.in`, `federal.bank.in`, `rbl.bank.in`, `yes.bank.in` (tested). `add-card.ts` rejects those URLs with "Could not detect bank". |

Fix for the patterns (verified against all 15 hosts):

```diff
-    [/(^|\.)idfcfirstbank\./, 'idfc-first', 'IDFC First Bank'],
-    [/(^|\.)federalbank\./, 'federal', 'Federal Bank'],
+    [/(^|\.)idfcfirst(bank)?\./, 'idfc-first', 'IDFC First Bank'],
+    [/(^|\.)federal(bank)?\./, 'federal', 'Federal Bank'],
-    [/(^|\.)rblbank\./, 'rbl', 'RBL Bank'],
+    [/(^|\.)rbl(bank)?\./, 'rbl', 'RBL Bank'],
-    [/(^|\.)(yesbank|uni)\./, 'yes', 'Yes Bank'],
+    [/(^|\.)(yes(bank)?|uni)\./, 'yes', 'Yes Bank'],
```

`urlKey` fix: key on the final path slug (host and path both changed, e.g. `hdfcbank.com/personal/pay/cards/credit-cards/swiggy-…`
→ `hdfc.bank.in/credit-cards/swiggy-…`), so a host-only strip is not enough.

---

## 1. Failing banks

| Bank | Source found | URL | ToS / robots status | Proposed config |
|---|---|---|---|---|
| **Federal** | robots.txt with `Sitemap:` — **verified** | `https://www.federal.bank.in/robots.txt` → `https://www.federal.bank.in/sitemap.xml` (1,409 URLs, 218 KB, plain `curl` 200) | Allows all except `*Liferay*`, `*LeadFormUser*`, `*emailsendportlet*`. **`Crawl-delay: 5`** (our `SCRAPE_DELAY_MS` is 5 000, OK). | Use the sitemap for **URL discovery only** (8 clean card URLs, below). |
| Federal | Card HTML pages — **blocked** | `https://www.federal.bank.in/credit-cards` | Radware Bot Manager. First request returns HTTP 200 with `<title>Radware Page</title>` (a challenge page, 118 KB); follow-up requests are redirected to `validate.perfdrive.com`. This is not a robots violation, it is an explicit anti-automation control. **Do not bypass.** | Content via manual/PDF route (§1.4). Never feed the challenge page to Gemini (§4 #3). |
| Federal | MITC / KFS / charges pages (sitemap lists them; **not fetched**, same Radware wall) | `/credit-cards-mitc`, `/revised-credit-card-charges`, `/rupay-wave-credit-card-kfs`, `/rupay-wave-credit-card-mitc`, `/compare-credit-cards` (all under `https://www.federal.bank.in`) | Same Radware wall for HTML. PDFs they link were not reachable. | Manual download in a normal browser, then ingest as PDF (§1.4). |
| **Yes Bank** | robots.txt / sitemap — **unverified** | `https://www.yesbank.in/robots.txt`, `https://www.yes.bank.in/robots.txt`, `…/sitemap.xml` | Every request timed out (20–30 s, 0 bytes) via curl `--http1.1` and via WebFetch, on both hostnames. Default curl gets `HTTP/2 INTERNAL_ERROR`. Consistent with edge-level filtering of non-browser clients, but the cause is **unconfirmed**. Not bypassed. | Switch host to `yes.bank.in`; verify robots/sitemap from your own network (commands below). Until then use PDFs. |
| Yes Bank | Official KFS PDF (**search result, not fetched**) | `https://www.yes.bank.in/sites/web/content/published/api/v1.1/assets/CONT07A77C257C7A4BDD85DB97E51D2B5B8F/native/yesbank_key_fact_statement.pdf?download=false` | Public document linked from the bank's own site. | Best single source: one PDF with joining/annual fees and caps per card type. |
| Yes Bank | Generic MITC V18 (**search result**) | `…/assets/CONTAA57595B2EF245259C4C623B1F7D33B3/native/ybl_mitc_pdf.pdf?download=false` (same host/prefix) | Public. | Cross-check for late fee, finance charge, cash advance, forex. |
| Yes Bank | Per-program MITCs (**search result**) | `…/CONT91A11DD3230A4AAAA124A3F3ED993F33/native/yes_private_prime_credit_card_mitc_pdf.pdf` (Private Prime); `https://webcdn.uni.club/nxwave/docs/CC_YesBank_MITC.pdf` (Uni, partner-hosted) | Public. | Co-brands (Uni already on file as `yes.json` → `uni.cards`). |
| **Bank of Baroda / BOBCARD** | Main site | `https://www.bobcard.co.in/` | **TLS fails verification**: curl error 60 (`unable to get local issuer certificate`) and WebFetch "unable to verify the first certificate" from two independent clients. Looks like a missing intermediate cert on the server. robots.txt could not be read for that reason. **No `-k` / `NODE_TLS_REJECT_UNAUTHORIZED=0` workaround**; that disables verification for every request in the process. | See "BOBCARD root cause" below. |
| BOBCARD | Generic MITC — **verified fetchable** | `https://online.bobcard.co.in/assets/BOBCARD_MITS.pdf` (200, `application/pdf`, 4 pages, 186 KB; content not read, no PDF tooling here) | Public document on a host that verifies cleanly. | Reference only: generic, not a per-card fee table. |
| BOBCARD | Current generic MITC + KFS (**search result**) | `https://media.bobcard.co.in/media/gaudahay/bobacard-mitc-kfs-17072026.pdf` | `media.bobcard.co.in` has the **same** TLS failure from here. | Download in a browser. |
| BOBCARD | Per-card MITCs (**search result**) | `https://media.bobcard.co.in/media/4wnez0dz/bobcard-consolidated-mitc.pdf` (consolidated, with TOC); `…/ssacgcjz/bobcard-uni-goldx-mitc-9.pdf` (Uni GoldX); `…/wldj0y5t/bobcard-scapia-mitc-1.pdf` (Scapia); `https://assets.getonecard.app/assets/legal/BOBCARD_MITC.pdf` (OneCard, partner-hosted) | Public. | Consolidated MITC is the best first candidate for a fee table across cards. |
| BOBCARD | Bank-published comparison page | **None found.** Search returned only third-party aggregators (bankcreds, paisabazaar, cardinsider, …) which disagree with each other on fees. | Aggregators have their own ToS and are not authoritative. | Do not use as a data source. Fine for spotting card names to look up in the official MITC. |
| Parent bank | `bankofbaroda.bank.in` | redirected from `bankofbaroda.in`; sandbox allow-list blocked the final host, so not read | — | Not needed; the cards are issued by BOBCARD Ltd. |

`bank-of-baroda.json` is currently an empty array and `yes.json` holds only Uni Card, so these two banks have
effectively no data. That is why PDFs matter more than discovery here.

### 1.1 BOBCARD root cause (a code bug, not only a site problem)

`discover-cards.ts:277-283` only falls back to the Playwright path when the static fetch *succeeds* with
fewer than 3 links. If `fetchHtml` **throws** (TLS error, 4xx, timeout), control jumps to the `catch` at line 286
and the browser is never tried. A server that omits its intermediate cert makes Node's `fetch` throw but Chromium
usually repairs the chain (AIA fetch), so the "client-rendered grid" explanation may not be the real cause.
I could not confirm it because Chromium will not launch in my sandbox. Smallest fix is in §4 #8.

### 1.2 Yes Bank: verify from your own network

```bash
curl -sS --http1.1 -m 20 -A "card-assist/0.1 (+contact)" -o - https://www.yes.bank.in/robots.txt | head -40
```

```bash
curl -sS --http1.1 -m 30 -A "card-assist/0.1 (+contact)" -o /dev/null -w "%{http_code} %{size_download}\n" https://www.yes.bank.in/sitemap.xml
```

If both time out from a normal home/office network too, treat Yes Bank as automation-hostile and use PDFs only.

### 1.3 Federal: sitemap discovery (tested)

Tested against the 1,409 sitemap URLs with the repo's `COMMON_LINK_EXCLUDES`. The current pattern also matched
`markup-fees-for-celesta-credit-card` and `federal-bank-launches-rupay-signet-contactless-credit-card` (verified
false positives). The anchored pattern below returns exactly 8 URLs:
`celesta`, `visa-celesta`, `imperio`, `visa-imperio`, `signet`, `rupay-signet`, `visa-signet`, `rupay-wave`.
Expect name-dedup to need a manual look (same product under Visa/RuPay variants).

### 1.4 Manual / PDF route for the blocked banks

Smallest version: add a `--from-file=<path>` option to `scrape-cards.ts` so `fetchPageText` (line 146) is skipped
for a card and text from `data/source-text/<slug>.txt` is used instead. A person saves the page text or PDF
text from their own browser. For PDFs, Gemini accepts them directly, so skip text extraction:

```ts
// scripts/scrape-cards.ts — inside extractCardsBatchData, instead of text for PDF-sourced cards
const pdf = { inlineData: { mimeType: 'application/pdf', data: fs.readFileSync(file).toString('base64') } };
const result = await retryWithBackoff(() => model.generateContent([prompt, pdf]), label);
```

Keep the PDF's own URL and version string (`CMITC_V18_05102026`, "GENERIC MITC 2.0 JUL 2026") in the card's
`description` or a new `sourceDoc` field so staleness is visible.

### 1.5 Ready-to-paste `DISCOVERY_SOURCES` changes (failing banks)

First add optional sitemap support (needed by Federal and recommended for §2):

```diff
 export interface DiscoverySource {
     listingUrls: string[];
+    /** robots.txt-listed sitemap files. Each <loc> goes through linkPattern/exclude like an index link. */
+    sitemapUrls?: string[];
     /** Href must match this to be considered a card detail page. */
     linkPattern: RegExp;
```

```diff
 // scripts/discover-cards.ts — inside the per-bank loop, after the listingUrls loop (before the byName dedupe)
+        for (const sitemapUrl of DISCOVERY_SOURCES[bankSlug].sitemapUrls ?? []) {
+            try {
+                const xml = await fetchHtml(sitemapUrl);
+                const src = DISCOVERY_SOURCES[bankSlug];
+                for (const [, loc] of xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)) {
+                    const url = loc.split('?')[0];
+                    if (!src.linkPattern.test(url) || COMMON_LINK_EXCLUDES.test(url) || src.exclude?.test(url)) continue;
+                    found.set(urlKey(url), { name: nameFromSlug(url), url });
+                }
+                console.log(`   ${sitemapUrl} → ${found.size} card link(s) so far`);
+            } catch (err) {
+                const message = err instanceof Error ? err.message : String(err);
+                failures.push(`${bankSlug}: ${sitemapUrl} — ${message}`);
+            }
+        }
```

`fetchHtml` sends `accept: text/html` (line 129); change it to `text/html,application/xml;q=0.9,*/*;q=0.8`
or the sitemap request may be rejected by strict servers.

Federal:

```diff
     'federal': {
-        // Radware bot protection intercepts this index; discovery reports it as a
-        // failed source rather than silently returning nothing.
-        listingUrls: ['https://www.federalbank.co.in/credit-card'],
-        linkPattern: /\/[a-z0-9-]*(celesta|imperio|signet|scapia|rupay|celeste)[a-z0-9-]*credit-card$/i,
+        // The HTML index is behind Radware, so it is deliberately not fetched. The sitemap
+        // is listed in robots.txt (Crawl-delay: 5) and is the only automated source.
+        // Card *content* needs the manual/PDF route; see docs/research/data-sources.md.
+        listingUrls: [],
+        sitemapUrls: ['https://www.federal.bank.in/sitemap.xml'],
+        linkPattern: /federal\.bank\.in\/(?:visa-|rupay-)?(?:celesta|imperio|signet|wave)[a-z0-9-]*credit-card$/i,
     },
```

Yes Bank (host change is from search results; the sitemap line is **unverified**, so leave it commented until §1.2 passes):

```diff
     'yes': {
-        listingUrls: ['https://www.yesbank.in/personal-banking/yes-individual/cards/credit-cards'],
+        listingUrls: [
+            'https://www.yesbank.in/personal-banking/yes-individual/cards/credit-cards',
+            // 'https://www.yes.bank.in/personal-banking/yes-individual/cards/credit-cards',  // verify path first
+        ],
+        // sitemapUrls: ['https://www.yes.bank.in/sitemap.xml'],  // UNVERIFIED — unreachable from research env
         linkPattern: /\/credit-cards?\/[a-z0-9-]+$/i,
     },
```

BOBCARD (config unchanged until the fetch fallback in §4 #8 is in; no verified sitemap or alternative index exists):

```diff
     'bank-of-baroda': {
+        // TLS: www.bobcard.co.in omits its intermediate cert. Do not disable verification.
+        // With the fetch→browser fallback in discover-cards.ts this may just work; otherwise use the MITC PDFs.
         listingUrls: ['https://www.bobcard.co.in/credit-card-types'],
         linkPattern: /bobcard\.co\.in\/[a-z0-9-]*card[a-z0-9-]*$/i,
     },
```

---

## 2. Working banks: would sitemaps beat index pages?

Yes for most, but only as a **supplement**. Method: ran each bank's current `linkPattern` + `COMMON_LINK_EXCLUDES`
over its sitemap, then compared slugs with the cards on file. "Candidates" are upper bounds: they include junk
the filters do not know about. Everything here is `pending` until scraped, so junk costs one fetch plus a Gemini
call, not bad data.

| Bank | Sitemap (from robots.txt) | Sitemap URLs | Pass filter | On file | Not on file | Verdict |
|---|---|---|---|---|---|---|
| Axis | `axis.bank.in/sitemap.xml` → `sitemap-english.xml` | 1,921 | 49 | 44 | 7 (e.g. `my-wings`, `platinum`, `supermoney`, `titanium-smart-traveler`; also junk `credit-card-for-housewife`, `pre-approved`) | Small gain. |
| HDFC | `hdfc.bank.in/robots.txt` lists 15 sitemaps; `sitemap.xml` used | 4,015 | 74 | 51 | 26 (real: `paytm-mobile`, `paytm-select`, `pine-labs`, `platinum-times`, `6e-rewards-indigo`, `6e-rewards-xl-indigo`, `harley-davidson-diners`, `titanium-times`; junk: `terms-and-conditions`, `membership-kit`, `easyemi/…`) | Worthwhile. |
| ICICI | `icici.bank.in/sitemap-index.xml` → `personal-banking-sitemap.xml` | 1,192 (single-line XML) | 95 | 38 | 72, mostly junk | Pattern `[a-z0-9-/]+` (`scrape-config.ts:132`) is too loose for sitemaps (EMI, FAQ, `list-of-branches`). Tighten before use. |
| IDFC First | `idfcfirst.bank.in/sitemap-index.xml` → `sitemap.xml` | 1,421 | 48 | 29 | 27 (real: `classic`, `millennia`, `select`, `rupay`, `vistara-credit-card`, `lic-classic-credit-card`; junk: `benefits`, `Quick-Cash`, `credit-card-referral-program`, `rural-banking/…kisan`) | Worthwhile. Note `Quick-Cash` is mixed case; `urlKey` lowercases. |
| IndusInd | `indusind.bank.in/sitemap.xml` | 2,406 | 35 | 40 | 1 (`pioneer-private`) | Index discovery is already near-complete. |
| SBI Card | `sbicard.com/sitemap.xml` | 479 | 81 | **3** | 78 | **Biggest gap.** SBI's canonical pages are flat (`/en/personal/credit-cards/simplyclick-sbi-card.html`; the nested `.page` URL redirects to it), but `linkPattern` (`scrape-config.ts:154`) requires two path segments, so it misses the flat form. Index page likely under-delivers as well. |
| AU | `au.bank.in/sitemap-index.xml` → `sitemap.xml` | 1,355 | 23 | 21 | 2 (`swipeup-program`, `swipe-up-…-platform`, both junk) | No gain. |
| HSBC | `hsbc.bank.in/sitemaps.xml` → `sitemaps-pages.xml` | 354 | 9 | 7 | 2 (real: `smart-value`, `visa-cashback`) | Small real gain. |
| Kotak | `kotak.bank.in/sitemap-index.xml` → `sitemap-personalbanking.xml` | 1,533 | 25 | **6** | 21 (real: `indian-oil`, `indigo`, `kotak-air`, `kotak-811`; junk: `credit-card-activation`, `credit-card-faqs`, `claim-…-reward-points`, `corporate-gold-card`, `biz-edge`) | Large gain; needs `exclude`. |
| RBL | robots.txt unreachable (cert error) | — | — | 4 | — | Not assessed. |

I could not tell which of these the HTML index pages already cover, since running discovery would need a
browser for some of them. The strongest evidence that index discovery under-delivers: SBI 3 on file vs ~80
candidate product URLs, Kotak 6 vs ~25.

robots.txt flags worth acting on:
- **ICICI disallows** `/personal-banking/cards/credit-card/emeralde-private-metal-credit-card`, and that card
  is on file (`icici.json:461`, `dataSource: scraped`). Add it to `exclude` for `icici` and decide whether to keep
  the record.
- HDFC's robots.txt names AI crawlers (ClaudeBot, GPTBot, …) and gives them `Allow: /`; its `Disallow: /` list
  is old scrapers. Only `/homeloans-cug` is disallowed for `*`. Fine.
- Axis disallows one `…primus-credit-card.pdf`; Kotak disallows `card-statement.html` and `application-status.html`.
  Neither is a scrape target.

Suggested additions (union with index links; same filters):

```diff
     'axis': {
         listingUrls: [...],
+        sitemapUrls: ['https://www.axis.bank.in/sitemap-english.xml'],
```

```diff
     'hdfc': {
         listingUrls: [...],
+        sitemapUrls: ['https://www.hdfc.bank.in/sitemap.xml'],
-        exclude: /credit-card-against-fd|upi-rupay-credit-card\.html/i,
+        exclude: /credit-card-against-fd|upi-rupay-credit-card\.html|terms-and-conditions|membership-kit|\/easyemi\//i,
```

```diff
     'icici': {
-        listingUrls: ['https://www.icicibank.com/personal-banking/cards/credit-card'],
-        linkPattern: /\/cards?\/credit-card\/[a-z0-9-/]+$/i,
+        listingUrls: ['https://www.icici.bank.in/personal-banking/cards/credit-card'],
+        sitemapUrls: ['https://www.icici.bank.in/personal-banking-sitemap.xml'],
+        linkPattern: /\/cards?\/credit-card\/[a-z0-9-]+(?:\/[a-z0-9-]*(?:credit-card|rubyx|sapphiro|coral)[a-z0-9-]*)?$/i,
+        exclude: /emeralde-private-metal-credit-card|emi-products|list-of-branches|benefits-and-features|\/faqs?$|terms-condition/i, // first entry: disallowed in robots.txt
```
(The ICICI `linkPattern` is a starting point, not tested; ICICI nests co-brand cards one level down, so test with `--dry-run` before committing.)

```diff
     'idfc-first': {
-        listingUrls: ['https://www.idfcfirstbank.com/credit-card'],
+        listingUrls: ['https://www.idfcfirst.bank.in/credit-card'],
+        sitemapUrls: ['https://www.idfcfirst.bank.in/sitemap.xml'],
         linkPattern: /\/credit-card\/[a-z0-9-]+$/i,
+        exclude: /\/credit-card\/(benefits|credit-card-referral-program|quick-cash)$/i,
```

```diff
     'sbi': {
         listingUrls: ['https://www.sbicard.com/en/personal/credit-cards.page'],
-        linkPattern: /\/en\/personal\/credit-cards\/[a-z0-9-]+\/[a-z0-9-]+\.(page|html)$/i,
+        sitemapUrls: ['https://www.sbicard.com/sitemap.xml'],
+        // flat .html is canonical; nested .page redirects to it. Name-dedup keeps one.
+        linkPattern: /\/en\/personal\/credit-cards\/(?:[a-z0-9-]+\/)?[a-z0-9-]+\.(?:page|html)$/i,
     },
```
(Pattern tested against `sbicard.com/sitemap.xml`: 150 URLs, all product pages, each card appears in 1–2 forms. Includes ~25 partner-bank variants, e.g. Karur Vysya, PSB; decide whether those belong in the app.)

```diff
     'kotak': {
-        listingUrls: ['https://www.kotak.com/en/personal-banking/cards/credit-cards.html'],
+        listingUrls: ['https://www.kotak.bank.in/en/personal-banking/cards/credit-cards.html'],
+        sitemapUrls: ['https://www.kotak.bank.in/sitemap-personalbanking.xml'],
         linkPattern: /\/cards\/credit-cards\/[a-z0-9-]+\.html$/i,
+        exclude: /credit-card-(activation|faqs|instant-callback)|claim-credit-card|corporate-|biz-edge|callback-old/i,
```

```diff
     'hsbc': {
         listingUrls: ['https://www.hsbc.co.in/credit-cards/'],
+        sitemapUrls: ['https://www.hsbc.bank.in/sitemaps-pages.xml'],
```

AU and IndusInd: no change.

### Other discovery notes
- `discover-cards.ts:34-35` sends a Chrome-120 `User-Agent` for both `fetch` and Playwright (line 149). That is an
  identity the scraper does not have. Replace with an honest UA that names the project and a contact URL/email.
  If a site then blocks it, treat that as the site's answer (§1), not something to work around.
- Federal's `Crawl-delay: 5` is the only bank that publishes one. 5 s between fetches already meets it.

---

## 3. Does the 15k cap cut off fee tables?

Cap: `scrape-cards.ts:158` and `add-card.ts:112` (`text.slice(0, 15_000)`), applied to the whole `innerText`
including nav, mega-menu and footer.

Static HTML → text (scripts/styles stripped), real card pages, old on-file URLs followed through redirects:

| Card | Text length | First fee-table marker | Hits past 15k |
|---|---|---|---|
| Swiggy HDFC (`hdfc.bank.in/credit-cards/swiggy-hdfc-bank-credit-card`) | 66,197 | joining/renewal/waiver/cash withdrawal at **47.4–47.7k**; cash advance 58.8k | all fee rows |
| Axis My Zone (`axis.bank.in/cards/credit-card/axis-bank-my-zone-credit-card`) | 76,666 | annual/joining at **59.5k**; finance charge 60.4k; late payment 60.6k | all fee rows |
| IDFC First Wealth (`idfcfirst.bank.in/credit-card/wealth`) | 65,449 | annual/joining at **26.1k**; cash withdrawal 28.6k | all fee rows |
| Amazon Pay ICICI (`icici.bank.in/…/amazon-pay-credit-card`) | 25,892 | annual/joining at 7.5k; waiver 8.1k | annual/joining fit; 5 of 17 forex mentions and later text cut |
| SBI SimplyCLICK | 5,527 | none found | n/a: fee content is JS-rendered, static fetch tells us nothing |

Caveat: `innerText` excludes `display:none` content, so real lengths are lower than these. Whether the fee
table sits inside a collapsed accordion (dropped) or an expanded one (kept) is page-specific. Still, three
of four measurable pages have their fee tables 2–4× past the cap.

Indirect evidence in the data itself, among published cards with `dataSource: "scraped"`:
- Axis (fee tables at ~59k): 8 of 8 have `cashWithdrawal: null`, 6 of 8 `forex: null`, 3 of 8 `annual: null` (IndiGo, Reserve, REWARDS).
- ICICI (fee tables at ~7k): 3 of 10 `cashWithdrawal: null`, 2 of 10 `forex: null`, 0 of 10 `annual: null`.

Consistent with truncation plus the null-not-zero rule, not proof (some cards may genuinely omit fees on the page).

Smallest fix (§4 #2): drop `header, nav, footer` before `innerText`, raise the cap to ~60k, and **log and record when
text is truncated**. Gemini 2.5 Flash handles this size easily; the cost is accuracy dilution in a 5-card batch,
so pair it with `BATCH_SIZE = 2` (`scrape-config.ts:16`).

---

## 4. Extraction reliability: ranked fixes

Ranked by (damage if it happens) × (likelihood), then by size of fix. Line numbers are in the current working tree.

| # | Failure mode | Where | Smallest fix | Size |
|---|---|---|---|---|
| **1** | **Known fee silently replaced by `null` or `0`.** `diffCards` reads `.value` (null stays null), and the "suspicious" test is `oldVal > 0 && newVal > 0`, so `1499 → null` and `1499 → 0` are never flagged. `applyValidChanges` then spreads the whole model output. With truncation (#2) and the "use null if unstated" prompt rule, this is the expected failure, not an edge case. | `scrape-cards.ts:327-345`, `365-387` | In `diffCards`: if `oldVal != null && newVal == null` → rejection ("page did not state it; keep existing"); if `oldVal > 0 && newVal === 0` → rejection unless the fee `description` matches `/free|nil|waive/i`. `applyValidChanges` already restores rejected fee fields. | ~8 lines |
| **2** | **Truncation at 15k chars** cuts fee tables (§3), and nothing records that it happened. | `scrape-cards.ts:158`; `add-card.ts:112` | Strip `header,nav,footer` before `innerText`; cap 60k; return `{text, truncated}`; print a warning and skip null-overwrites for truncated cards. Set `BATCH_SIZE` to 2. | ~10 lines |
| **3** | **Challenge / error pages reach the LLM.** Only guard is `length < 200`. Radware's page is 118 KB; a Kotak 404 page was 22k chars of nav text. HTTP status is never read. The model sees no card data, returns nulls, and #1 writes them. | `scrape-cards.ts:149-158, 467`; `add-card.ts:106-112, 317` | Keep the `Response` from `page.goto`; reject if `!resp.ok()`, or if `title`/text matches `/Radware|Access Denied|Request unsuccessful|captcha|Just a moment|Page not found|404/i`, or if the text contains none of `fee|charges|annual`. Count it as failed. | ~8 lines |
| **4** | **No schema validation before merge.** Only `name`, `benefits`, `feesAndCharges` truthiness is checked; `src/lib/cardSchema.ts` exists but is only used by the CI validator and the app. A bad category, a string where a number belongs, or `perInr: 0` is written to disk and caught later (or shipped, if CI is skipped). `add-card.ts` has no check at all and `existingCards.push(card)` also skips the duplicate-name check. | `scrape-cards.ts:292-300, 522-524`; `add-card.ts:240-255, 349-357` | `const r = cardSchema.safeParse(merged); if (!r.success) { log r.error.issues; keep original }`. Use the same call in `add-card.ts` and reject names already in any bank file. Set `status` from the parse result, not `benefits.length` (line 385). | ~10 lines |
| **5** | **One failure loses the whole bank.** `retryWithBackoff` rethrows after 3 tries; `extractCardsBatchData` does not catch; the throw reaches `main().catch` and exits 1. `writeBankCards` runs only after *all* batches of a bank (line 533). HDFC is ~10 Gemini calls: a quota error on call 9 discards calls 1–8. A JSON parse error returns `[]` and marks all 5 cards failed (301-304). | `scrape-cards.ts:278, 301-304, 490, 533-535, 587` | Wrap line 490 in try/catch (keep originals on error) and write the bank file after each batch. On parse failure, retry the batch once card-by-card. | ~12 lines |
| **6** | **Rate-limit handling covers only HTTP 429.** Gemini 500/503 ("model overloaded") and network resets are not retried. The 35 s initial backoff doubles to 35/70/140 s; there is no spacing between Gemini calls apart from fetch delays, and no early exit when the daily quota is gone (it burns 3 retries per batch for every remaining batch). | `scrape-config.ts:195-196`; `scrape-cards.ts:278` | Retry on `status` 429/500/503/504 and on `ECONNRESET`/`fetch failed`; after a retried-out 429, stop the run (`quota exhausted`) instead of continuing. | ~6 lines |
| **7** | **Positional matching of batch output to input.** If Gemini returns more than N items, `validPages[j]` is `undefined` and line 503 throws, crashing the run (and with #5, losing the bank). If it returns fewer or reorders, cards get each other's data. Response is also parsed with a greedy `/\[[\s\S]*\]/` (line 284). | `scrape-cards.ts:284, 293-299, 502-504`; `add-card.ts:233, 242-249` | Pass `generationConfig: { responseMimeType: 'application/json' }` (line 275) so no regex is needed. Match results to inputs by `link` (it is in the schema) and drop unmatched or duplicate links. | ~8 lines |
| **8** | **The diff only sees `name/cardType/description`, five fees and a `category:value` benefits fingerprint.** Changes to `perInr`, `type`, caps, `minTxnInr`, `perks`, `lounge`, `networks`, `annualFeeWaiver` are invisible, so a "2 points per ₹100 → per ₹200" correction counts as no change. Worse, `diffs.length === 0` keeps the **old** card (line 527), discarding those extracted changes, while any single visible diff merges the **entire** model output including unreviewed fields (365-367). Inconsistent either way. Also `name` is diffed but accepted, so a model rename passes. | `scrape-cards.ts:314, 351-360, 517-529` | Fingerprint each benefit as `category|type|value|perInr|capPerMonthInr|capPerYearInr|minTxnInr` and add `perks` titles, `lounge`, `networks`, `annualFeeWaiver`. Treat `diffs.length===0` as "keep original" (as now) only after that is in. Pin `name` like `link` and `bankName` (line 379). | ~15 lines |
| **9** | **`add-card.ts` prompt drift** (details below). Cards added this way violate the rules the scraper enforces and can fail CI. | `add-card.ts:35-62, 126-189` | Best: export `fetchPageText`, `buildBatchExtractionPrompt`, `extractCardsBatchData`, `diffCards`, `applyValidChanges` from a shared module and import in both scripts; or have `add-card` write a `pending` stub (as `stubFor` in `discover-cards.ts:204`) and invoke the scraper path. Copying the prompt text again would drift again. | move ~150 lines, 0 new logic |
| **10** | **Discovery bugs** that hide cards: static-fetch error skips browser fallback (BOBCARD); `urlKey` is host-sensitive; spoofed UA. | `discover-cards.ts:34-35, 114-121, 277-283` | Wrap the static fetch in its own try/catch and fall through to `fetchRenderedHtml`; key on final slug; honest UA. | ~6 lines |
| 11 | Prompt size: 5 × 15k chars + each card's full current JSON ≈ 25k tokens per call, so one bad card's parse failure costs 5. Fine for the model's context window; the issue is blast radius, covered by #5 and BATCH_SIZE 2. | `scrape-cards.ts:171-254` | See #2, #5. | — |
| 12 | `robots.txt` is never consulted by any script (ICICI Emeralde Private Metal is disallowed and on file). | `discover-cards.ts`, `scrape-cards.ts` | Per-bank `exclude` entry as shown in §2. A runtime robots check is more than needed here. | 1 line/bank |

### 4.1 `add-card.ts` vs `scrape-cards.ts` prompt drift

| Rule | `scrape-cards.ts` | `add-card.ts` |
|---|---|---|
| Missing fee | `null`, **never 0** (`:227-229`) | `<number>` (`:155-159`) and **"use 0 for fees and 1 for general reward rate" (`:171`)**: the exact thing the scraper forbids. Invents a 1% base rate. |
| Categories | Canonical list injected from `CATEGORIES` (`:222-223`) | Free-text examples (`:141`, `:149`): "Grocery"/"Online Shopping" etc. fail `cardSchema` and `validate:cards`. |
| `perInr` basis | Required for points/miles (`:191`, `:233-234`) | Absent. "2 per ₹100" and "12 per ₹200" both become `2`/`12`. |
| Caps / `minTxnInr` | Present (`:194-196`) | Absent. |
| `networks`, `lounge`, `annualFeeWaiver`, `fuelTransaction` | Present (`:185, 212-217`) | Missing except `fuelTransaction`. |
| `cardType` | enum + "cobrand for partner-branded" (`:235-236`) | Adds a fee threshold ("premium if annual > ₹2000", `:168`) the other script does not apply. |
| Base reward | not forced | "Always include a General category" (`:176`) → fabricated row when the page has none. |
| Type definitions | `FeeJson.value: number \| null`, `perInr`, `status` (`:33-79`) | `value: number`, no `perInr`/`status`/`lounge`/`networks` (`:35-62`). |
| Post-processing | `applyValidChanges` pins `link`/`bankName`, sets `status` | Sets `link`/`bankName`/`updatedAt` only (`:250-253`); `status` unset (schema defaults to `published`). |
| Failure on extra items | n/a | `pages[i]` is `undefined` if model returns too many (`:248`) → TypeError. |
| Mock | keeps fields | Fakes `joining: 0` (`:214`). Harmless but trains wrong shape. |

---

## 5. What to do first

1. Fixes #1–#4 are all small, local to `scrape-cards.ts`, and stop wrong numbers reaching disk. Do them before widening discovery. More stubs + more scraping = more exposure to #1.
2. Add `sitemapUrls` and the SBI/Kotak/HDFC/IDFC/HSBC entries (§2). Highest yield: SBI, Kotak.
3. Fix `BANK_URL_PATTERNS` (§0) and `urlKey` (#10) before adding `.bank.in` sitemap entries, or duplicates appear.
4. Federal and Yes Bank: PDF/manual route (§1.4). Decide whether that is worth building for 2 banks; the alternative is to leave them out and say so in the app.
5. BOBCARD: fix the fallback (#10) and re-run discovery before building anything. If Chromium also fails TLS, use the MITC PDFs.
6. Check each bank's Terms of Use before enabling CI discovery against the new sitemaps.

## 6. Reproducing the probes

```bash
curl -sSL --http1.1 -m 30 -A "card-assist-research/0.1" https://www.federal.bank.in/robots.txt
```

```bash
curl -sSL --http1.1 -m 60 -A "card-assist-research/0.1" -o fed.xml https://www.federal.bank.in/sitemap.xml && grep -o '<loc>[^<]*' fed.xml | grep -ciE 'celesta|imperio|signet|wave'
```

Do not loop pages on `federal.bank.in`: after the first request Radware redirects to a challenge host.
