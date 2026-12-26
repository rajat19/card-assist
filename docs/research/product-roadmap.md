# card-assist: product roadmap (competitor, user, monetisation and SEO research)

Written 2026-12-27. Effort key: **S** ≤ 2 days, **M** ≤ 2 weeks, **L** > 2 weeks (one developer).

## Bottom line

1. **Nobody can find card-assist yet, and that is the biggest problem.** The site has one route (`src/App.tsx`), and `public/404.html` bounces every deep link to `/`. GitHub Pages serves that file with HTTP 404, so any deep link would be uncrawlable even if we added routes. Only 35 of 245 known cards are published. Fix both before building features. Prerendered per-card pages are about M of work and are the main route to traffic.
2. **The data model is ahead of the data.** `Lounge` and `networks` are already in `src/types/creditcard.ts` and the scraper prompt asks for them. In the current working tree, **0 of the 35 published cards have `lounge` or `networks` filled**. Lounge rules and RuPay/UPI are the two most-discussed 2025 topics in the Technofino results below. Filling them is an S–M data job, not a new feature.
3. **The moat is the net-value engine plus independence.** `estimateNetValue` is deterministic, handles caps and fee waivers, and treats unknown fees as `null`, not 0. Comparison sites that earn per approved card are widely accused of ranking by payout (HonestMoney, a competitor, says "optimized for revenue, not for your wallet"). PointsMax and RewardMatrix compete on explicitly not taking affiliate money. Keep ranking payout-blind and monetise through disclosed click-outs after traffic exists.
4. **Next features, in order of evidence:** welcome and milestone benefits in the model, structured lounge rules, "which card for this purchase" and a multi-card wallet, and a devaluation/change feed. The scraper's `diffCards` already produces the diffs for the feed.
5. **Do not build** approval-odds prediction, accounts or a backend, or native apps in the next two quarters. Approval criteria are not published in usable form (see G8), and a wrong "likely approved" is worse than none.

**Research limits you should know about:**
- Reddit (r/CreditCardsIndia) was blocked for both search and fetch in this environment.
- Technofino pages returned HTTP 403. User-need evidence is therefore from Technofino thread titles and search-result summaries only, with no Reddit evidence. Treat the quotes as pointers to verify, not citations.
- "PointsMath" does not exist as far as I could find. I assumed **PointsMax**.
- Bank-app comparators and CRED's card features were not surveyed in depth.
- Affiliate payouts come from third-party blogs and network listings, not bank rate cards.

---

## 1. Competitors

| Product | What it does | How it earns | What card-assist lacks | Source |
|---|---|---|---|---|
| **CardInsider** | 500+ cards, side-by-side compare, offers and lounge details, bill reminders, apply flow with cashback on application | Affiliate + display ads | Lounge detail, offers, apply flow, 2× the cards | [site](https://cardinsider.com/), [Play Store](https://play.google.com/store/apps/details?id=com.cardinsider.creditcards&hl=en_IN) |
| **Technofino** | Forum: MITC analysis, devaluation megathread, yearly "best cards by category" lists, user-built calculators | Not established | Devaluation alerts, community-verified data, category picks | [devaluation thread](https://technofino.in/community/threads/devaluation-revaluation-alerts-and-regular-updates-%E2%80%93-all-latest-updates-in-one-place.40913/page-2), [best cards 2026](https://technofino.in/community/threads/best-credit-cards-2026-category-wise-credit-card-recommendation-by-technofino.46312/) |
| **CardExpert** | Editorial reviews, best-card lists, optional paid consultation | Per CardCheck's page; not verified | Editorial depth on premium and travel cards | [CardCheck comparison](https://cardcheck.in/vs/cardexpert) (biased source) |
| **BankBazaar / Paisabazaar** | Compare and apply, eligibility filters, credit-score check | Lead fees; HonestMoney estimates ₹800–3,000 per approval | Eligibility filters, score check, apply flow | [HonestMoney](https://honestmoney.in/credit-cards/credit-card-comparison-tools-india-affiliate-bias-exposed) (competitor view) |
| **CRED** | Card recommendations inside the CRED app | Referral fees and data monetisation per HonestMoney; not verified | Wallet and statement data, which is the real advantage | same |
| **PointsMax** | Points-to-₹ redemption ranking, transfer partners, **devaluation timeline since 2023**, 5-question quiz, fee breakeven calculator, expiry reminders. 25+ cards, 14 banks | AdSense only; says no affiliate | Redemption values, devaluation tracker, breakeven view | [about](https://www.pointsmax.in/about) |
| **CardCheck** | **Eligibility checker** (likely / maybe / unlikely), ₹ rewards calculator, quiz, "Card Roast" (your card vs better ones), weekly MITC verification | Partly affiliate, disclosed | Eligibility, MITC-verified freshness | [cardcheck.in](https://cardcheck.in/vs/cardexpert) |
| **ccreward.app, SaveSage, cards.ayushdk.com** | MCC-based "which card for this amount and category", 3-card compare, routing through SmartBuy or iShop | Free, open source | "Which card for this purchase", portal-routing rates | [list](https://cards.ayushdk.com/), [ccreward](https://github.com/aashishvanand/credit-card-rewards-india-calculator) |
| **Bank-app comparators** | Not surveyed | n/a | n/a | n/a |

**What card-assist already does that most of these don't:**
- Net value after fees and spend-based waivers (`netValue.ts:148-151`).
- Honest unknowns: `FeeItem.value: null` is distinct from 0.
- Tier and cap caveats flagged in the UI (`hasAssumedCaps`).
- Open JSON data with a validation gate in CI.
- No signup.

---

## 2. User needs

Themes from Technofino threads. No Reddit evidence was reachable (see limits above).

| Theme | Evidence |
|---|---|
| **Approval / eligibility is the first question** | Thread titles: [Getting rejected for every credit card?](https://technofino.in/community/threads/getting-rejected-for-every-credit-card.18782/), [Bank Wise Minimum CIBIL Score for Card Approval](https://technofino.in/community/threads/bank-wise-minimum-cibil-score-for-card-approval.9544/), [cards without income proof](https://technofino.in/community/threads/any-credit-cards-without-income-proof-physical-verification.20378/). Members quote cutoffs such as Axis above ~736 and HDFC above ~732. It is anecdotal and bank policy changes often. |
| **Lounge access has become conditional on spend** | 2025: Yes Bank needs ₹1L/quarter spend, Federal Celesta cut to 2 visits per quarter from Oct 2025, Scapia raised its threshold to ₹20k/month, Canara RuPay Select needs ₹10k/quarter. See [Yes Bank](https://technofino.in/community/threads/yes-bank-credit-card-devaluation-now-spend-1l-to-get-free-lounge-access.33739/page-2), [Scapia](https://technofino.in/community/threads/scapia-credit-card-devalued.46858/), [Canara](https://technofino.in/community/threads/canara-bank-rupay-select-cc-airport-lounge-is-now-conditional.38556/). Technofino's founder predicted most banks would follow ICICI with quarterly spend gates. |
| **Devaluation tracking is a standing need** | A dedicated [megathread](https://technofino.in/community/threads/devaluation-revaluation-alerts-and-regular-updates-%E2%80%93-all-latest-updates-in-one-place.40913/page-2) spans multiple pages. PointsMax built a product feature on the same data. |
| **"Which card for this purchase / sale"** | [Best credit card for different types of transactions](https://www.technofino.in/community/threads/best-credit-card-for-different-types-of-transactions.7402/). The [BBD / Great Indian Festival thread](https://technofino.in/community/threads/which-credit-cards-should-you-keep-ready-for-bbd-amazon-great-indian-festival-2026.49205/) says: "Do not assume a Flipkart-branded card will automatically be the best card on Flipkart." |
| **Welcome and milestone benefits drive card choice** | [Cards with milestone benefits](https://technofino.in/community/threads/cards-with-milestone-benefits.34541/). The [HDFC Millennia RuPay thread](https://technofino.in/community/threads/hdfc-millennia-rupay-credit-card-launch-6-to-12-on-amazon-5-flipkart-myntra-sony-liv-swiggy-tata-cliq-uber-zomato-bookmyshow-cult-fit.42898/) discusses a ₹1,000 voucher at ₹1L/quarter, a fee-reversal voucher, and a **₹1,000 cap on the 5% category cashback**. The current model sees none of these. |
| **RuPay credit on UPI** | The Technofino thread listing [HDFC Millennia RuPay](https://technofino.in/community/threads/hdfc-millennia-rupay-credit-card-launch-6-to-12-on-amazon-5-flipkart-myntra-sony-liv-swiggy-tata-cliq-uber-zomato-bookmyshow-cult-fit.42898/) and the [PhonePe-HDFC RuPay cards](https://technofino.in/community/threads/devaluation-revaluation-alerts-and-regular-updates-%E2%80%93-all-latest-updates-in-one-place.40913/page-3) (Ultimo: 8 lounge visits; UNO: none). A June 2025 report said MDR was being applied to RuPay-credit UPI transactions at some merchants. |
| **Distrust of affiliate-ranked sites** | HonestMoney's [affiliate-bias piece](https://honestmoney.in/credit-cards/credit-card-comparison-tools-india-affiliate-bias-exposed). It is a competitor, so treat it as an indicator, not proof. |

---

## 3. Gap table

Ordered by priority. "Effort" was judged against the code (notes in the last column of the section below the table).

| # | Gap | Evidence | User impact | Effort | Depends on |
|---|---|---|---|---|---|
| G1 | **No indexable pages** (one route; 404.html redirect) | `src/App.tsx`, `public/404.html`; all competitors have per-card URLs | Very high: no organic acquisition | M | Stable card slug; sitemap; ideally a custom domain |
| G2 | **210 discovered cards unpublished** (35/245 live) | `status: 'pending'` stubs; competitors list 500+ and 25+ | High: "my card isn't here" | M | `scrape-cards --pending-only`, `validate:cards`, Gemini quota, human spot-check |
| G3 | **Lounge rules unmodelled** (0/35 populated; `precondition` is free text) | Technofino 2025 devaluations (Yes, Federal, Scapia, Canara) | High, a top recurring topic | S data / M model | Extend `Lounge` with `{ visits, period, minSpendInr, spendPeriod }`; scraper prompt tweak; filter and compare rows |
| G4 | **Networks / RuPay-on-UPI** (0/35 populated; no UPI flag) | Millennia RuPay thread; PhonePe RuPay cards; UPI MDR reports | High for the RuPay-curious | S–M | Fill `networks`; add `upiEnabled` plus a UPI spend category in `categories.ts`; many cards exclude UPI from rewards, so read `conditions` |
| G5 | **Welcome and milestone benefits** not in net value (5 of 35 mention them, as free-text perks) | Technofino milestone threads; Millennia voucher example | High: for many cards the first-year value is the decision | M | New `Milestone` and `WelcomeBenefit` types; `cardSchema.ts` validation; scraper prompt; `netValue.ts` year-one vs steady-state; UI row |
| G6 | **Cap pooling is wrong** (`netValue.ts:123` applies `monthlyCap(match.benefit)` per spend category, so two categories hitting the same benefit each get the full cap) | Millennia 5% is capped ₹1,000 across all merchants (Technofino) | Medium–high: overstates net value for cap-heavy cards | S | Group breakdown by `benefit` object, cap once. Unit test in `netValue.test.ts`. **Fix before publishing more cards.** |
| G7 | **"Which card for this purchase"** | ccreward.app, cards.ayushdk.com, Technofino BBD thread | High, most shareable use case | M | Reuse `bestMatch` + `effectiveRatePct` (export `bestMatch`); category/merchant picker; better on top of G9 |
| G8 | **Eligibility / approval odds** | CardCheck's checker; Technofino approval threads | High, but risky | L (M for a published-minimums filter) | Needs `eligibility { minIncomeInr, minAge, employment }` on the card type and in scraper; bank pages seldom publish CIBIL cutoffs; community numbers are anecdotal. Ship only "meets published criteria" with a disclaimer |
| G9 | **Multi-card wallet optimisation** | Technofino "keep cards ready" threads; ccreward | High for existing cardholders | M | Wallet state (localStorage); per-category best-of-wallet allocation reusing `bestMatch`; spillover when a cap is hit needs G6 |
| G10 | **Devaluation / change feed** | PointsMax tracker; Technofino megathread | High retention driver | M (feed) / L (email or push alerts) | `diffCards` in `scrape-cards.ts` already emits diffs. Persist to `src/data/changelog.json`, render a page + RSS. Alerts need a backend, so defer |
| G11 | **Net value ignores forex, fuel surcharge, redemption value, lounge worth** | `feesAndCharges.forex` exists but is unused; point values are fixed estimates in `rewardValue.ts` | Medium | S–M | Optional "travel spend" input; per-card redemption notes |
| G12 | **Saved and shareable profile** (no persistence) | CardCheck's quiz and PointsMax's quiz are one-shot too | Medium: return visits, social sharing | S | Spend profile to URL params and localStorage (`use-spend-profile.ts`) |
| G13 | **No monetisation path** | See section 4 | n/a until traffic | M | G1 and G2 first. Disclosure copy; click-out links with `rel="sponsored"` |
| G14 | **Data freshness proof** | CardCheck advertises weekly MITC checks | Medium: trust | S | `StaleDataBadge` and `updatedAt` already exist; add "last verified" to card pages and a visible changelog |

**How effort was judged from the code:**
- **Net-value engine.** `estimateNetValue` is one pass over the profile with `bestMatch` per category (`netValue.ts:115-168`). Extending it for welcome and milestone benefits means adding fields to the return type and one more summand. The hard part is data capture, not arithmetic.
- **`Benefit` model.** It already carries caps and `minTxnInr`, but not the pooled caps, tier thresholds or exclusions noted in the `bestMatch` comments (`netValue.ts:96-105`).
- **Scraper.** `scrape-cards.ts` sends a single prompt template to Gemini, accepts a JSON array, and rejects suspicious fee changes. A new field costs one prompt edit, one `cardSchema.ts` rule, and a backfill run. Welcome and milestone benefits are text-heavy and need the human spot-check to stay trustworthy. Eligibility is harder: the pages often omit it.
- **Routing.** Adding `/cards/:slug` is S, but without prerendering it is invisible to search (section 5).

---

## 4. Monetisation

**Reported payouts** (third-party sources; verify with the networks):

| Channel | Reported payout | Source |
|---|---|---|
| BankBazaar credit card CPL via Cuelinks | up to ₹225 per lead | [Cuelinks](https://www.cuelinks.com/campaigns/bank-bazaar-cpl-affiliate-program) |
| Paisabazaar Axis card CPL via Cuelinks | up to ₹252 per lead; valid applications only | [Cuelinks](https://www.cuelinks.com/campaigns/paisabazaar-affiliate-program) |
| Direct bank programmes via Cuelinks / Admitad / EarnKaro | Axis ₹500–1,000, SBI ₹500–1,000, HDFC ₹400–900 per approved card (one blog, about a year old) | [affreborn](https://affreborn.com/credit-card-affiliate-programs/) |
| Display ads | AdSense only is PointsMax's model | [PointsMax](https://www.pointsmax.in/about) |

**Operational facts:**
- Tracking takes 5 minutes to 7 days, validation 15–45 days, payout 60–90 days.
- Some campaigns require pre-approved creatives. The BankBazaar campaign forbids YouTube, in-app and API traffic.
- Networks deduct TDS (5%, or 10% without PAN).

**Illustrative sizing** (assumptions are mine): 10,000 monthly visits × 2% apply click-through × 15% approved and validated × ₹500 ≈ ₹15,000/month. That is meaningful only after G1/G2. Do not build billing, accounts or a dashboard for it.

**What the RBI rules allow and forbid.**
- **Rules checked:** the consolidated [RBI (Commercial Banks – Credit Cards and Debit Cards: Issuance and Conduct) Directions, 2025](https://www.rbi.org.in/scripts/BS_ViewMasDirections.aspx?id=13155), dated 28 Nov 2025, which replaces the 2022 Master Direction for commercial banks. I also checked the [Digital Lending Directions, 2025](https://rbidocs.rbi.org.in/rdocs/notification/PDFs/36NT8C402BE7C2A349E0BFFF3C526668CD7A.PDF), but that read was secondary only.
- **Who may solicit:** the issuer alone decides whether to issue; DSAs, DMAs and agents are limited to soliciting and servicing. The issuer is liable for mis-selling by its agents. Banks will therefore impose content-approval terms on affiliates. Expect to be treated as a marketing agent.
- **Disclosure:** the Most Important Terms and Conditions (MITC) must be disclosed in stages, starting at marketing. No charge may be levied that was not disclosed. Reward and cashback terms must be shown transparently. Our fee and benefit data is therefore a regulated-content surface: show source links, the "last verified" date, and unknowns as unknown.
- **Consent and contact:** the card needs explicit consent; telemarketing is bound by TRAI/NCPR and 10:00–19:00 contact hours. card-assist should not collect phone numbers or contact applicants. Hand off to the bank's own flow.
- **Fees to agents:** in the digital lending rules, fees to an LSP are paid by the regulated entity and must not be collected from borrowers. Do not charge users or take a fee for "application help".
- **Not verified (check with counsel before launch):**
  - Whether the Digital Lending Directions cover card marketing at all.
  - One secondary source says public DSA lists and up-front fee disclosure start **1 Jan 2027**. I could not confirm this against the primary text.
  - ASCI and CCPA misleading-advertising rules, and DPDP Act obligations. None were researched.
  - Keeping the spend profile client-side, as now, keeps us out of most DPDP exposure.

**Recommended policy:**
- Rank by net value only.
- Show a disclosed "Apply" button (`rel="sponsored nofollow"`) per card where a programme exists.
- State on the page that sponsorship never changes ranking.
- No "guaranteed approval" or "pre-approved" claims.
- Start with one network (Cuelinks) after traffic exists.

---

## 5. Distribution and SEO on GitHub Pages

**Constraints:**
- Static hosting only.
- The site lives under `/card-assist/` on a user domain (`vite.config.ts` sets `base`; `index.html` uses `rajat19.github.io/card-assist/`).
- The SPA bounce in `public/404.html` means deep links return **HTTP 404** to crawlers. A client-rendered `/cards/x` route would never be indexed.

**Plan:**

| Step | What | Effort |
|---|---|---|
| 1 | Add route `/cards/:slug` plus a stable slug per card (bank + name, kebab-case) | S |
| 2 | **Post-build prerender script** that emits `dist/cards/<slug>/index.html` for each published card, reusing the built `index.html` and injecting `<title>`, meta description, canonical, OG tags, JSON-LD and a plain-HTML summary (fees, top benefits, net value for a default profile). The files are real, so they return 200, and React hydrates on top. Prefer this to migrating to `vite-react-ssg`: it is a ~100-line script over the existing JSON | M |
| 3 | `sitemap.xml` generated at build; add `Sitemap:` to `public/robots.txt` | S |
| 4 | Programmatic pages from data: bank pages (13), category pages ("best fuel cards", "best lounge cards", etc.), top comparison pairs (not all 245² pairs) | M |
| 5 | JSON-LD: `BreadcrumbList` and `Organization`. Google's [search gallery](https://developers.google.com/search/docs/appearance/structured-data/search-gallery) lists Product, Breadcrumb, Review snippet and Q&A, and **no credit-card or financial-product rich result**. schema.org's `CreditCard` type is harmless vocabulary but will not produce a rich snippet. Do not fabricate ratings | S |
| 6 | Custom domain (a project site under a user domain accrues authority poorly and `/card-assist/` appears in every URL) | S, plus about ₹800/year |

**Expectations:**
- A developer-week gets 245 + ~40 indexable pages with correct metadata.
- Ranking is the long pole. Head terms ("best credit card India") are held by BankBazaar, Paisabazaar, CardInsider and Technofino, so target long-tail: "`<card>` annual fee waiver", "`<card>` vs `<card>`", "`<card>` lounge access conditions", and "best card for `<merchant>`".
- Expect months, not weeks, to meaningful organic traffic.
- Cheap non-SEO distribution: a shareable spend-profile URL (G12), and answering "which card for X" in Technofino and Reddit threads with a link to the calculator (check each community's self-promotion rules first).

---

## 6. Roadmap

### Milestone 1: Findable and correct (~3–4 weeks)

Goal: every published card has a crawlable page, and the numbers are right before there are more of them.

- **G6** pool caps in `estimateNetValue` (S).
- **G1** `/cards/:slug`, prerender script, sitemap, JSON-LD, canonical (M); custom domain (S).
- **G2** publish the 210 backlog in batches with `--pending-only`, gating on `validate:cards`; spot-check premium cards by hand (M).
- **G14** "last verified" on each card page (S).
- **G12** profile in URL and localStorage (S).

*Done when:* the sitemap lists ≥ 245 pages, Search Console shows them indexed, and no card's net value is changed by the cap fix without an explanation in the PR.

### Milestone 2: Answer the questions people actually ask (~6–8 weeks)

Goal: cover the Technofino-style questions that sites today answer only in forum threads.

- **G3 + G4** populate `lounge` and `networks`; structured lounge rules; RuPay and UPI filters and compare rows (S data + M model).
- **G5** welcome and milestone benefits in the type, scraper, validator and net value (year one vs steady state) (M).
- **G7 + G9** "which card for this purchase" and a wallet optimiser sharing one allocation function (M).
- **G10** change feed from `diffCards` persisted to `changelog.json`, with a feed page and RSS (M).
- **G11** forex and redemption notes as optional inputs (S–M).

*Done when:* the 35-card sample's top-5 for three realistic profiles still matches a hand calculation; a wallet of 3 cards produces a per-category allocation; the changelog has at least 10 real entries.

### Milestone 3: Retain and earn (~6+ weeks, only if M1 traffic exists)

- **G13** disclosed Apply click-outs through one network; disclosure copy; counsel review of RBI/ASCI/DPDP questions above (M).
- **G8** "meets published criteria" filter (M). Only if the scraper can extract income and age criteria for ≥ 60% of cards.
- Email alerts on devaluation of saved cards (L). Needs a backend or a third-party list; decide only if the RSS feed gets usage.
- Redemption-value calculator (PointsMax overlap), only if users ask.

### Not now
- Approval-odds prediction: there is no data to calibrate it.
- User accounts and a backend: nothing above needs one before M3.
- More AI chat: the deterministic engine is the product; Gemini stays an explainer.

---

## Sources

- Competitors: [CardInsider](https://cardinsider.com/), [HonestMoney](https://honestmoney.in/credit-cards/credit-card-comparison-tools-india-affiliate-bias-exposed), [CardCheck](https://cardcheck.in/vs/cardexpert), [PointsMax](https://www.pointsmax.in/about), [ccreward](https://github.com/aashishvanand/credit-card-rewards-india-calculator)
- Technofino: [devaluation megathread](https://technofino.in/community/threads/devaluation-revaluation-alerts-and-regular-updates-%E2%80%93-all-latest-updates-in-one-place.40913/page-2), [milestones](https://technofino.in/community/threads/cards-with-milestone-benefits.34541/), [approval](https://technofino.in/community/threads/bank-wise-minimum-cibil-score-for-card-approval.9544/), [festive-sale cards](https://technofino.in/community/threads/which-credit-cards-should-you-keep-ready-for-bbd-amazon-great-indian-festival-2026.49205/)
- RBI: [Credit Cards and Debit Cards Directions 2025](https://www.rbi.org.in/scripts/BS_ViewMasDirections.aspx?id=13155), [Digital Lending Directions 2025](https://rbidocs.rbi.org.in/rdocs/notification/PDFs/36NT8C402BE7C2A349E0BFFF3C526668CD7A.PDF), [2022 Master Direction](https://rbidocs.rbi.org.in/rdocs/notification/PDFs/92MDCREDITDEBITCARDC423AFFB5E7945149C95CDD2F71E9158.PDF)
- Affiliate: [Cuelinks BankBazaar](https://www.cuelinks.com/campaigns/bank-bazaar-cpl-affiliate-program), [Cuelinks Paisabazaar](https://www.cuelinks.com/campaigns/paisabazaar-affiliate-program), [affreborn](https://affreborn.com/credit-card-affiliate-programs/)
- SEO: [Google structured data gallery](https://developers.google.com/search/docs/appearance/structured-data/search-gallery)
