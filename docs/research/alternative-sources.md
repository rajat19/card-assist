# Alternative card-data sources when a bank blocks automation

Research only. Written 2026-12-27. No scripts or data were changed. Related: [data-sources.md](data-sources.md) (bank-site extraction, blocked-bank details).

## Bottom line

1. **Primary source for a blocked bank is still the bank's own KFS/MITC PDF**, saved by a person in a normal browser and fed through the PDF route in [data-sources.md §1.4](data-sources.md). RBI makes banks publish charges and issue a KFS and MITC, so these documents are authoritative, dated, and born-digital (text layer, no OCR). No regulator or association mirrors them; I found no central RBI/IBA repository.
2. **Best new find: [CardAdvisor's open dataset](https://cardadvisor.in/data)** (CC BY 4.0, commercial reuse allowed, attribution required). It covers all three blocked banks (Federal 6 cards, Yes 12, BOBCARD 17), so use it as the **cross-check and lead list**, not as primary. It has no per-field source link, and its `lastVerified` means "last changed", not "last re-checked".
3. **It already paid for itself.** On 26 published cards that exist in both, annual fees agree on 17 of 22 comparable cards. The 5 conflicts are real bugs in our data: a stale manual record (Federal Celesta ₹3,500 vs ₹0) and what looks like the scraper's null→0 bug (Axis Atlas and Horizon at ₹0). See [spot-check](#spot-check-our-data-vs-cardadvisor).
4. **Never use as data:** BankBazaar, Paisabazaar, CardInsider, CardExpert and Technofino all forbid copying or automated access in their terms (Technofino also reserves AI rights and blocks ClaudeBot). PointsMax forbids scraping substantial content. A human may read them for leads; nothing from them goes into `src/data/cards/`. I did not scrape or spot-check any of them.
5. **Affiliate feeds and commercial APIs don't fit.** Cuelinks and EarnKaro ship offers and payout info, not card terms. BankKaro's card API is partner-gated. CardAPI doesn't list Federal, Yes or BOBCARD and forbids re-serving data.
6. **Add two cheap channels:** a GitHub "data correction" issue template (crowdsourcing, needs an issuer-document link) and a short email to each blocked bank. Neither is automatable, both are low-effort.

## Source comparison

Role key: **Primary** = may write a value to the card file. **Cross-check** = compare only; disagreement raises a flag. **Lead** = a human may read it to find what to look up. **Never** = do not ingest.

| Source | Fields | Accuracy / freshness | Legal position on reuse | Effort | Role |
|---|---|---|---|---|---|
| **Bank KFS / MITC PDFs** (bank-hosted) | Joining/annual fee, waiver, forex, cash-advance, late fee, interest, grace period; **not** reward rates or lounge detail | Authoritative; versioned (`key-fact-statement-07-09-2026-1`, `kfs-v9-27_01_26`); one Federal KFS covers many cards | Public regulatory disclosure. Federal's PDF 302s to a Radware challenge from automation (not bypassed); Yes errors at the edge; BOBCARD's `online.` host is fetchable, `media.` host has the TLS fault | M: PDF route via Gemini, plus manual download for Federal/Yes | **Primary** for fees. Reward and lounge detail need the product page or T&C PDF |
| **Partner-hosted bank MITC** (e.g. Scapia on Cloudinary, OneCard, Uni) | Same as above, per co-brand | Official issuer document; Scapia MITC fetched fine (200, PDF 1.7, 11 pages) | Same document, different host; no bot wall hit | S | **Primary** for co-brands |
| **RBI / IBA mirror** | n/a | Searched; no central MITC/KFS repository exists (RBI publishes card *statistics* only) | n/a | n/a | Not available |
| **Card networks** (Visa, Mastercard, RuPay/NPCI) | Network-level lounge templates, e.g. RuPay Select/Platinum: 2 domestic/quarter, 2 international/year *if the bank opts in*; Visa Infinite 4/quarter, Signature 2/quarter | Template only; issuers override per card. Visa figures I found are from a 2017 issuer-hosted PDF. `rupay.co.in/lounges` returned no readable body text to my fetcher; Mastercard not probed | Not assessed (ToS unread) | M | **Cross-check** ceiling for lounge counts. Never primary: the issuer decides per card |
| **[CardAdvisor open dataset](https://cardadvisor.in/data)** | 22 fields: fees, waiver spend, forex, APR, eligibility, reward min/max and per-category rows with monthly cap, point value, perk types. Extra files: lounges (190 cards), valuations, transfers, changelog | 313 cards, snapshot 2026-12-26, hourly rebuild. No per-field source URL. Excludes portal accelerators. Oldest Federal/Yes/BOBCARD entries date from 2026-11-13 | **CC BY 4.0**, "including commercially"; credit CardAdvisor and link back. robots.txt allows `/data/`; `/api/` disallowed, so use static `/data/*.json`. Descriptive UA recommended | S: one JSON download | **Cross-check** + lead list + changelog tripwire |
| **[india-credit-card-benefits](https://github.com/technomadindie/india-credit-card-benefits)** (GitHub) | Fees, late-fee slabs, earn rules with caps, redemption values, lounge, **per-figure source and MITC version** | ~101 cards; Federal 1 and BOBCARD 1 (both Scapia); no Yes. Created 2026-12-03, 4 commits, so young | Data **CC BY 4.0**, code MIT | S | **Cross-check**; also a good model for a `sourceDoc` field |
| **CardAPI** (commercial) | Fees, rewards, perks across 11 markets | India: 12 issuers, 321 cards, **no Federal, Yes or BOBCARD**. Weekly checks paused | Paid plans only. No re-serving raw data, cache only while subscribed, delete within 30 days, no warranty | M + monthly cost | **Never** (no blocked-bank coverage, licence lock-in) |
| **BankBazaar** | Fees, rewards, offers | Not assessed (not scraped) | Terms: personal, non-commercial; no robot, spider "or manual process" to copy; no derivative work | n/a | **Never**; human lead only |
| **Paisabazaar** | Same | Not assessed | Terms: no commercial use; no robot/spider/scraper | n/a | **Never**; human lead only |
| **CardInsider** | Same | Not assessed | Terms: no "data mining, robots"; no reproduction; no commercial use. Also an affiliate (`/go/` links) | n/a | **Never**; human lead only |
| **CardExpert** | Same | Not assessed | Terms: no robot/spider/scraper; no copying "without our prior written permission" | n/a | **Never**; human lead only |
| **Technofino** | Community threads, CreditPedia wiki, guides | Crowd-sourced, uneven | Cloudflare content signal `ai-train=no`, `use=reference`; robots disallows ClaudeBot and other AI crawlers; site terms bar redistribution without consent; forum posts need link and credit | n/a | **Never**; human lead only |
| **PointsMax** (`pointsmax.in`; the `.com` domains are a different, US product) | Transfer partners, point values, devaluations | 25+ cards, 14 banks. Its own pages conflict slightly (HSBC transfers) | robots allows all, but terms: "may not scrape, republish, or reproduce substantial portions … without permission"; linking with attribution is allowed | n/a | **Never** as data. CardAdvisor has transfers and valuations under CC BY, so use that |
| **Cuelinks / EarnKaro** (affiliate) | Offers, campaigns, payouts. Cuelinks v3 `offers`/`campaigns` return title, terms, tracking URL, dates | Cuelinks says its API gives no merchant product feeds. EarnKaro Axis page: no deep-link, offline reporting | Publisher agreement; needs an account | M | **Never** for card terms |
| **BankKaro / CardGenius** | Card benefits, fees, eligibility, reward estimates (100–130+ cards) | Claimed real-time sync per a partner site | Partner-gated, no public docs or terms; would make us an affiliate (disclosure and conflict-of-interest burden) | L, contractual | **Never** unless we decide to become a partner |
| **Crowdsourced corrections** | Anything, with a link | Only as good as the linked document | Contributors keep ownership; we'd need a short licence line in the template | S | **Lead**, merged only after a maintainer checks the issuer document |
| **Bank product team / press office** | Whatever they agree to send; possibly structured feeds | Authoritative if given | Written permission is the cleanest legal position | S to write, slow to answer | **Primary**, if granted |

## Evidence

### What RBI requires banks to publish

From the [Credit Cards and Debit Cards: Issuance and Conduct Directions, 2025](https://www.rbi.org.in/Scripts/BS_ViewMasterDirections.aspx?id=13155) (commercial banks, issued 28 Nov 2025, RBI/DOR/2025-26/155, shown as updated 1 Oct 2026):

| Para | Requirement |
|---|---|
| 11(1) | One-page **Key Fact Statement** with the application |
| 11(2), 91–92 | **MITC** term-sheet, highlighted and published or sent at onboarding and on change; minimum Arial-12 |
| 22 | Interest rates published on the website |
| 72 | Reward and cashback details displayed on the website |
| 76 | "The details of all the charges associated with cards shall be displayed on the card-issuer's website" |

So every issuer must expose fees and charges publicly. The paragraphs I retrieved do not say the KFS/MITC *files* must be on the website, but all three blocked banks do host them. NBFC card issuers (BOBCARD Ltd is one; my inference from the issuer name) fall under a parallel set of NBFC Directions; I did not read that text.

### Machine-readability of the PDFs

Fetched: `online.bobcard.co.in/assets/BOBCARD_MITS.pdf` (PDF 1.5, 4 pages, 186 KB) and the Federal-Scapia MITC on `res.cloudinary.com` (PDF 1.7, 11 pages, 240 KB). Both contain text streams (`BT … TJ` operators, 10 and 19 streams) and at most one image, so they are born-digital and Gemini can read them directly, as [§1.4](data-sources.md) proposes. I did not run a full text extraction (no PDF tools here). Fee **tables** are still the risky part; check one extracted table per bank by hand before trusting the batch.

PDF file names carry version or date strings (`key-fact-statement-07-09-2026-1`, `kfs-v9-27_01_26`, `bobacard-mitc-kfs-17072026`). Record that string in the card (`sourceDoc`) so staleness is visible.

### Spot-check: our data vs CardAdvisor

Method: normalised exact-name match between `src/data/cards/*.json` and CardAdvisor `cards.json` (26 of the 35 `published` cards matched; the other 210 of 245 cards are `pending` stubs and were excluded). Aggregators were **not** spot-checked because their terms forbid it.

| Field | Both known | Agree | Conflict |
|---|---|---|---|
| Annual fee | 22 | 17 | 5 |
| Joining fee | 24 | 16 | 8 |
| Forex markup | 19 | 14 | 5 |

| Card | Ours (source, date) | CardAdvisor (verified) | Diagnosis |
|---|---|---|---|
| Federal Celesta | annual/joining ₹3,500, forex 3.5% (manual, 2025-09-06) | ₹0/₹0, forex 2% (2026-12-12) | **Ours is stale.** Federal's KFS, as summarised in search results (I could not fetch it: Radware), says joining and annual are NIL for customers onboarded on or after 3 April 2023, forex 2% for Celesta, 3.5% for Signet/Imperio. The old ₹3,000 fee survives only for older customers. Our single-value schema cannot express "depends on onboarding date" |
| Axis Atlas | annual/joining ₹0 (scraped, 2026-03-02) | ₹5,000/₹5,000 | Looks like the null→0 overwrite in [data-sources.md §4 #1](data-sources.md) |
| Axis Horizon | ₹0/₹0 (scraped, 2026-03-02) | ₹3,000/₹3,000 | Same pattern |
| ICICI Coral | ₹499 (manual) | ₹500 | Rounding or GST; needs a tolerance rule |
| IndusInd Legend | joining ₹9,999, forex 3.5% (manual) | ₹5,000, forex 1.8% | **Unresolved**; needs the bank's document |

Three of five conflicts are our data being wrong; none is proof that CardAdvisor is right. Only Celesta was checked against an issuer document (via search summary). Treat every conflict as "ask the primary document".

## Recommendation per blocked bank

| | Primary | Cross-check | Why / what to do |
|---|---|---|---|
| **Federal** | Manual download of Federal's KFS and schedule of charges (`federal.bank.in/documents/d/guest/…`, listed in search results; my one request got a 302 to a Radware challenge, so I stopped). One KFS PDF covers all cards. Scapia: partner MITC on Cloudinary (fetchable) | CardAdvisor (6 cards: Celesta, Imperio, Signet, Paisaback, ValueMax Fuel, Scapia; verified up to 2026-12-26) and technomadindie (Scapia) | Replace the stale Celesta record first. Use the CardAdvisor changelog as a tripwire to know when to re-download. Email Federal's card team to ask whether a documents allow-list or feed exists |
| **Yes Bank** | KFS PDF and per-program MITCs (Private Prime, Uni on `webcdn.uni.club`). Unreachable from my network (edge `INTERNAL_ERROR`); verify from your own network per [§1.2](data-sources.md), and if it works with an honest UA, automate; otherwise manual download | CardAdvisor (12 cards, all last verified 2026-11-13, so the oldest). technomadindie has none | Our `yes.json` holds only Uni Card, so this bank needs the most work. Co-brand partner CDNs (Uni, Kiwi) may be easier than the bank host |
| **BOBCARD** | `online.bobcard.co.in` MITC PDF (fetchable now, generic only). Per-card consolidated MITC is on `media.bobcard.co.in`, which has a TLS fault: download in a browser, and **ask BOBCARD to fix the certificate chain** (a legitimate support request) | CardAdvisor (17 cards, includes OneCard and Uni GoldX co-brands) and technomadindie (Scapia) | `bank-of-baroda.json` is empty. Fix the discovery fallback per [§1.1](data-sources.md) first; if that's not enough, use the consolidated MITC |

Not recommended for any of the three: aggregator pages, CardAPI, affiliate feeds.

## Cross-validation strategy

Run after every scrape or PDF import and on a weekly CI schedule. One static download (`cards.json`, honest UA, cached, `/data/` path only), no new dependency.

1. **Fields compared:** annual fee, joining fee, fee-waiver spend, forex %, lifetime-free, network, base reward rate. Match by normalised name plus issuer, with a hand-kept alias map.
2. **Tolerance:** fees within ₹1 (GST/rounding, e.g. Coral 499 vs 500); forex within 0.05 points.
3. **Disposition on disagreement:** never auto-overwrite. Write a row to a `needs-review` report with both values, both dates, and the source document. Primary wins only if its document date is newer than the secondary's `lastVerified`.
4. **Suspicion rules:**
   - Ours `0` and theirs `> 0`: probable null→0 bug; block the write.
   - Ours known and the new scrape `null`: keep ours (already [#1](data-sources.md)).
   - A card present in the open dataset and missing from ours: lead for discovery.
5. **Freshness tripwire:** `changes.json` in the same dataset lists per-card changes. A change to a Federal, Yes or BOBCARD card means "re-download that bank's PDF", which is the only way to refresh a blocked bank.
6. **Provenance:** store `sourceDoc` (URL plus version string) and `verifiedAt` on every card. Show `StaleDataBadge` when a blocked bank's value rests on a document older than a set threshold, or only on the open dataset.
7. **Attribution:** keep a visible "Cross-checked with data from CardAdvisor (CC BY 4.0)" line in the app and README. If CardAdvisor ever becomes the only source for a field, say so in the UI.
8. **Dependency risk:** both open datasets are young and maintained by individuals. Download a frozen release (CardAdvisor publishes Zenodo DOIs) and keep a copy so a disappearance costs us a cross-check, not data.

## Crowdsourcing and bank outreach

**GitHub issue template** (`.github/ISSUE_TEMPLATE/data-correction.yml`): required fields are card name, field, value you see, value in our app, **link to an issuer document and its date or version**, and a checkbox "I am not pasting copyrighted text". Label `data-correction`. A maintainer verifies against the document before merging. This is the right route for banks we can't automate. technomadindie's CONTRIBUTING flow is a usable model (MIT).

**Bank outreach**: one short email per blocked bank to its card product team or digital partnerships contact (find the address on the bank's site; I did not find or verify any). Ask: (a) permission to read the public KFS/MITC PDFs on a weekly schedule with an identified UA, (b) an allow-list or feed if one exists, (c) for BOBCARD, a fix for the certificate chain. Low odds, low cost, and a written yes is the strongest legal footing.

## What I did not verify

- **Aggregator accuracy.** Their terms forbid copying and automation, so I recorded the terms and stopped. Any claim that they are more or less accurate than bank data is unmeasured.
- **BankBazaar** terms came from fetching `conditionsofuse.html` (quoted above); **CardInsider** from `/terms-conditions/`; Paisabazaar and CardExpert from direct fetches; Technofino and the RBI search summaries from search results. None was reviewed by a lawyer, and "no scraping" clauses in a contract are separate from copyright in facts. Treat this as a position to confirm, not legal advice.
- **Federal facts** (3 April 2023 NIL fees, 2% Celesta forex) come from a search-result summary of Federal's KFS, not a fetch (Radware wall).
- **Network pages** (Visa, Mastercard, RuPay): lounge rules come from search results and third-party articles; the RuPay page returned only a title and Mastercard was not probed. Treat as unverified until someone reads the first-party pages in a browser.
- **CardAdvisor reliability.** The dataset claims "researched from primary sources", but I could not audit that. 17 of 22 agreement is encouraging, not proof. Its `lastVerified` is "last changed", so a stale value can look recent.
- **Mastercard, Cuelinks and EarnKaro terms** were not read.

## Probe log (all read-only, 3–4 s apart, UA `card-assist-research/0.1`)

- robots.txt: bankbazaar, paisabazaar, cardinsider, cardexpert, technofino, pointsmax.in, cardadvisor.in. `pointsmax.com`, `pointsmaxapp.com` returned 502 through the proxy.
- Terms: paisabazaar, cardexpert (fetched and grepped), bankbazaar, cardinsider, pointsmax.in, cardapi.dev, technofino (search).
- Data: `cardadvisor.in/data/cards.json`, `lounges.json`; GitHub API tree and commits, one raw card file.
- PDFs, one GET each: Federal KFS (302 to challenge, stopped), Yes KFS (edge error), BOBCARD MITC (200), Scapia MITC on Cloudinary (200).
- No TLS verification was disabled, no challenge was followed, no retries on blocks.
