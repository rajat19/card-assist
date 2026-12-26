# Reward-point valuations for `src/lib/rewardValue.ts`

Researched 27 Dec 2026. Scope: every reward currency on `published` cards in `src/data/cards/*.json`, plus the common currencies on `pending` stubs (HDFC, SBI, AU, HSBC, Kotak, IndusInd, Axis).

## How much to trust this

- **Primary (bank) pages I could read directly:** Kotak's UPI RuPay rewards page, a Kotak notice. Several other bank pages and PDFs (ICICI, Federal MITC, IDFC T&C, SBI Card, Axis) either 404'd, redirected or returned compressed PDF I could not parse here. So **bank figures below for ICICI, Federal, IDFC, SBI and Axis are second-hand**, quoted by aggregators that say they read the bank terms. Re-check the ones marked ⚠ against the bank MITC before shipping.
- **Axis' 1 Jan 2027 cuts** (Atlas, Magnus, Burgundy) are reported by several independent sites, all citing Axis' notice to cardholders dated 1 Dec 2026. I did not see the notice itself.
- **Technofino** and **CardExpert** pages mostly did not surface in search; Technofino was used only for HDFC's 15 May 2026 earn change and the Adani One launch-era value. Everything else leans on CardAdvisor, CardInsider, CardMaven, PointsFly, travelwith.cc and similar aggregators. Several of these agree with each other because they copy the same bank terms. Treat agreement among them as weak evidence.

## The rule used for "what the app should use"

The app multiplies accrual × ₹/pt and ranks cards on it, and labels the result an estimate. So the value should be what an ordinary holder gets **without trip-specific optimisation**:

1. Use the best **fixed-rate issuer route** that every holder can use (statement credit, flat catalogue/voucher rate, issuer travel portal at a stated ₹ rate).
2. Do **not** use airline/hotel transfer sweet spots as the app value. They depend on the award chart, the day, and annual transfer caps. They are listed as "best" for reference.
3. Closed-loop currencies at face value (myCash, Adani points, Air+ miles) use face value, because the card only makes sense if you spend them there.

## 1. Currency table

"Cons." = conservative (cash / statement credit / catalogue). "Best" = best practical (portal, airline or hotel transfer). Confidence: **H** = several sources agree, at least one traces to bank terms; **M** = sources conflict or are single-origin; **L** = thin.

| Currency | Cards (published unless marked *pending*) | Cons. ₹/pt | Best ₹/pt | App should use | Why / caps / devaluations | Source + date |
|---|---|---|---|---|---|---|
| **Axis EDGE Reward Points** | Magnus, Reserve, IndianOil Axis, LIC Axis Signature, REWARDS; *pending*: Select, Privilege, Burgundy Private | 0.20 | 0.40 (Magnus/Reserve 5:2 to a ₹1 partner mile); 0.80 only Burgundy Private (5:4, moving to 5:3) | **0.20** (H) | Catalogue/voucher/portal rate is the only route not tied to a partner award chart. **Magnus/Burgundy:** from **1 Jan 2027** earn above ₹1.5 L/month drops 35→24 EDGE per ₹200 (extra points stop at 20,000/month); Travel EDGE 5X limited to first ₹50k/month; fee to ₹15,000 (one source: from 1 Jul 2027, unconfirmed). Apr 2026: Accor/Marriott/Qatar removed (Accor, Qatar back at 5:1; Marriott not). Group A cap 1 lakh pts/yr, Group B 4 lakh. 28 Aug 2026: gift cards/tolls earn nothing, DCC markup 2%. Per-point value itself unchanged. | [CardAdvisor, Axis EDGE Miles vs Reward Points](https://cardadvisor.in/articles/axis-edge-miles-vs-edge-reward-points-2026) (upd. 12 Dec 2026); [travelwith.cc, Magnus devaluation](https://travelwith.cc/news/2026-12-01-axis-magnus-devaluation-earn-above-15-lakh-falls-from-35-to) (1 Dec 2026); [CardAdvisor value table](https://cardadvisor.in/articles/what-your-credit-card-points-are-worth-in-rupees-2026) (upd. 12 Dec 2026) |
| **Axis EDGE Miles** | Horizon, Atlas (modelled as cashback in the data); *pending*: IndianOil Axis Premium (one source says it earns EDGE Miles; unverified) | 1.00 (Travel EDGE or card bill) | Atlas today ≈2.0 (1:2 to KrisFlyer etc.). **After 1 Jan 2027:** Atlas Group A 2:1 ≈ 0.25–0.30, Group B 1:1 ≈ 0.50–0.60, so best falls to about the 1.00 Travel EDGE floor. Horizon stays 1:1 (≈1.0–1.2) | **1.00** (M) | ₹1 Travel EDGE is the floor the card design relies on. ⚠ I could not confirm the ₹1 Travel EDGE rate on an Axis page. Atlas: Group A cap cut to 30,000 EDGE Miles/yr (Group B 1.2 lakh); closed to new applicants since Sep 2025; renewal fee ₹5,000→₹10,000 + GST from 1 Jul 2027. Atlas ratio cuts effective **1 Jan 2027** (transfers by 31 Dec 2026 still get old ratios). | [travelwith.cc Atlas devaluation](https://travelwith.cc/news/2026-12-01-axis-atlas-devaluation-group-a-transfers-fall-from-12-to-21) (1 Dec 2026); [CardMaven Atlas](https://cardmaven.in/axis-atlas-devaluation-january-2027/) (Dec 2026); [CardAdvisor value table](https://cardadvisor.in/articles/what-your-credit-card-points-are-worth-in-rupees-2026) (12 Dec 2026) |
| **IndiGo BluChips** (replaces 6E Rewards) | IndiGo Axis Premium; *pending*: IndiGo Axis, IndiGo Kotak Premium, IndiGo IDFC FIRST | 0.50 | 0.87 (single cheap routes) to 1.24 (cheap seats booked ~2 months out) | **0.65** (M) | Axis/some reviewers quote ₹1 per BluChip, but IndiGo publishes no fixed rate; it varies by route, date, fare and tier. Independent tests: ₹0.54–0.87 (CardMaven spot checks, 17 Dec 2026); ₹0.76–0.77 average over 25 redemptions on 14 routes (PointsHub, Nov 2026). BluChips cover base fare only; taxes and fees are cash. Only has value if you fly IndiGo. | [CardMaven BluChip guide](https://cardmaven.in/indigo-bluchip-loyalty-program-guide/) (17 Dec 2026); [PointsHub](https://pointshub.xyz/valuations/what-are-indigo-bluchips-worth) (Nov 2026); [PickMyWork](https://www.pickmywork.com/indigo-axis-bank-credit-card-review-2026/) (2026) |
| **Airtel Axis cashback** | Airtel Axis (data models it as 1 reward point/₹100) | 1.00 | 1.00 | **1.00** (H) | Not a points currency. The card pays cashback: 25% Airtel bills, 10% utilities via Airtel Thanks, 1% other. Since **12 Apr 2026** the 25% tier is capped at 2× base-category spend that month (was a flat ₹250). Lounge access ended 12 Apr 2026. | [CreditSmart](https://creditsmart.in/airtel-axis-bank-credit-card/) (2026); [CardMaven](https://cardmaven.in/airtel-axis-bank-credit-card/) (2026) |
| **ICICI Reward Points (standard)** | Coral, Platinum Chip, Sapphiro, Rubyx, Emeralde, HPCL Coral, Manchester United | 0.25 | 0.25 (some aggregators claim 0.35–0.50 for Sapphiro/Rubyx; not corroborated) | **0.25** (H) | ICICI quotes 1 RP = ₹0.25 for catalogue, vouchers and (on some cards) cash. ₹99 + GST per redemption. Air India transfer 6:1 on these cards. Points expire after 3 years. | [PointsFly ICICI guide](https://pointsfly.ai/blog/icici-reward-points) (4 Nov 2026, figures checked 29 Oct 2026); [travelwith.cc](https://travelwith.cc/programs/icici-reward-points) (2026) |
| **ICICI Reward Points (premium)** | Emeralde Private Metal, Times Black | 0.40 (statement credit; Metal capped at 50,000 pts per cycle) | 1.00 (iShop flights/hotels, brand/travel vouchers, Air India Maharaja Club 1:1) | **0.40** (M) | Fixed rate with no caveat is the 0.40 statement credit. ₹1 is "up to" and iShop shows the real value at checkout. ⚠ If the data's accrual for Emeralde Private Metal is truly 6 RP per ₹100, ₹1/pt would imply 6% on all spend, which is implausible; see section 3. | [PointsFly ICICI guide](https://pointsfly.ai/blog/icici-reward-points) (4 Nov 2026) |
| **MakeMyTrip myCash** | MakeMyTrip ICICI Bank | 1.00 (at MMT checkout) | 1.00 | **1.00** (H) | ICICI's terms say ₹1 My Cash = ₹1. Closed loop: cannot be encashed, no rail/offline/Pay-at-Hotel bookings. Source conflict on expiry (1 year on older Signature card, none on the newer ₹999 card) and on per-booking caps (one site: 10% of flight base fare, 20% of hotel). | [CardsXP](https://www.cardsxp.com/makemytrip-icici-credit-card-review-2026/) (2026); [CreditSmart](https://creditsmart.in/icici-makemytrip-signature-credit-card/) (2026); [ICICI MMT T&C PDF](https://www.icici.bank.in/managed-assets/docs/personal/cards/credit-cards/tnc-mmt-holiday-vouchers.pdf) (not parseable here) |
| **Adani One reward points** | Adani One ICICI Signature, Platinum | 0.25 (a few sources) | 1.00 | **1.00** (M ⚠) | Most 2026 sources: 1 Adani Reward Point = ₹1, redeemed on Adani One (flights, hotels, duty free, rail), no redemption fee. Two reviews say ₹0.25; a Technofino thread from the launch era says ₹0.50. The ₹1 reading is the only one consistent with the card's "up to 7% value back" marketing. Closed loop. Re-check against the ICICI Adani One MITC. | [CardInsider](https://cardinsider.com/icici-bank/adani-one-signature-credit-card/) (updated 3 Apr 2026); [Technofino launch thread](https://technofino.in/community/threads/icici-bank-adani-one-credit-cards-full-details.27377/) (c. 2024) |
| **Emirates Skywards miles** | Emirates Skywards ICICI Emeralde | 0.40 | 0.90–1.50 | **0.50** (M) | No bank or airline rupee rate exists. ICICI cut earn on this card 2.5→2 miles/₹100 on **15 Jan 2026**; Emirates raised award prices about 15% on **20 May 2026**. A ₹0.50 planning value is the low-risk figure. | [travelwith.cc Skywards](https://travelwith.cc/programs/emirates-skywards) (2026); [MyFlightOffers](https://myflightoffers.com/Indian-Payment-Guides/emirates-skywards-icici-credit-card-review-2026/) (2026) |
| **HDFC Reward Points: Infinia / Diners Club Black** | *pending*: Infinia, Diners Club Black, Black Metal | 0.30 (cash / statement credit) | 1.00 (SmartBuy flights/hotels; 1:1 KrisFlyer, Flying Blue, Finnair Plus) | **1.00** (H) | SmartBuy flights and hotels at a fixed ₹1 is easy and available to every holder; points can cover up to 70% of a booking. Caps: sources conflict (75,000 RP vs 1.5 lakh RP per month). **1 Jul 2026:** brand vouchers via SmartBuy capped at 3,000 accelerated points per month (Infinia 5X voucher return falls from ~16.7% to ~6% at high voucher spend). 2026 spend minimum to keep Infinia (₹18 L/yr). No cut to per-point value. | [CardAdvisor HDFC transfers](https://cardadvisor.in/articles/hdfc-reward-points-transfer-guide) (2026); [CardExpress SmartBuy cap](https://cardexpress.in/articles/hdfc-smartbuy-voucher-rewards-capped-3000-devaluation-2026) (Jul 2026); [Book1a](https://book1a.com/blog/hdfc-smartbuy-voucher-devaluation-the-end-of-the-easy-voucher-game/) (2026) |
| **HDFC Reward Points: Regalia family** | *pending*: Regalia, Regalia Gold, Diners Club Privilege | 0.20 (cashback); 0.35 products/vouchers | 0.50 SmartBuy; 0.65 Gold Catalogue; ≈0.85–0.90 via Accor ALL 2:1 | **0.50** (M) | Same logic as Infinia: SmartBuy fixed rate. **15 May 2026:** Regalia Gold earn changed from points per ₹150 to per ₹200 (4/₹150 → 5/₹200; Infinia/DCB unchanged). Regalia Gold lounge access became spend-gated in 2026. | [Technofino thread](https://technofino.in/community/threads/hdfc-reward-points-on-200-per-transaction-instead-of-150.47879/) (eff. 15 May 2026); [PickMyCard Regalia Gold](https://www.pickmycard.in/blog/hdfc-regalia-gold-devaluation-2026) (2026); [CardAdvisor value table](https://cardadvisor.in/articles/what-your-credit-card-points-are-worth-in-rupees-2026) (12 Dec 2026) |
| **HDFC other RP / CashPoints** | *pending*: Freedom, MoneyBack+, Platinum, Titanium etc. | 0.20 (MoneyBack+ CashPoints) | 0.20 | **0.20** (M) | Non-premium HDFC points. Millennia CashPoints are ₹1 statement credit, but the data already models Millennia and Swiggy HDFC as cashback, so no constant is needed. | [CardAdvisor value table](https://cardadvisor.in/articles/what-your-credit-card-points-are-worth-in-rupees-2026) (12 Dec 2026) |
| **Tata NeuCoins** | Tata Neu Infinity HDFC (data models as 1.5% cashback) | 1.00 (Tata brands only) | 1.00 | none needed | 1 NeuCoin = ₹1 only at Tata Neu brands; no cash, no transfer, expire at end of the 12th month. From 25 Nov 2026 HDFC cardholders claim NeuCoins in the Tata Neu app. The data's "cashback" treatment overstates flexibility but not the rate. | [CardAdvisor value table](https://cardadvisor.in/articles/what-your-credit-card-points-are-worth-in-rupees-2026) (12 Dec 2026) |
| **SBI Reward Points** | SimplyCLICK; *pending*: other non-miles SBI | 0.25 | 0.25 | **0.25** (H) | 4 RP = ₹1 on most SBI cards. From **1 Apr 2026** statement credit only in multiples of 4,000 pts (was 2,000), max 60,000 pts (₹15,000) per card per month; ₹99 + GST per redemption (e-vouchers fee-free per one source). PhonePe SBI and Air India SBI Signature are exempt from parts of this. | [CardTrail SBI guide](https://cardtrail.in/rewards/sbi-reward-points-redemption-guide/) (2026); [CardAdvisor value table](https://cardadvisor.in/articles/what-your-credit-card-points-are-worth-in-rupees-2026) (12 Dec 2026) |
| **SBI Travel Credits** | *pending*: SBI Card Miles Elite | 0.25 (catalogue) | 1.00 (transfer up to 1:1 to airlines/hotels) | **0.50** (M) | Travel bookings and statement credit at ₹0.50. Apr 2026 caps hit statement credit/catalogue only, not transfers. 1 Dec 2026: 1% fee on fuel above ₹50,000 and on transit/toll above ₹30,000 per cycle. | [Magnify Miles Elite](https://magnify.club/guides/sbi-miles-elite-credit-card-review/) (2026); [points.casa updates](https://points.casa/credit-cards/updates/) (Dec 2026) |
| **KrisFlyer miles (direct)** | *pending*: KrisFlyer SBI Apex | 0.50–0.60 (economy awards) | 2.00+ (business) | **0.60** (M) | Miles credit straight to KrisFlyer each statement; no cash alternative. Aggregators put KrisFlyer at ₹1.0–1.1, an independent view at ₹0.50–0.60 for economy. Used the lower end: this is the generic-airline-mile floor. | [travelwith.cc KrisFlyer](https://travelwith.cc/programs/krisflyer-miles) (Jul 2026); [points.casa Apex](https://points.casa/credit-cards/sbi/krisflyer-apex/) (2026) |
| **IDFC FIRST Reward Points** | WOW, Wealth; *pending*: Select, Classic, Millennia | 0.25 | 0.25 on WOW/Wealth/Select | **0.25** (H) | IDFC's rewards page and the Wealth T&C quote 1 RP = ₹0.25; ₹99 + GST per redemption. Higher tiers (Ashva 0.40, WOW Black/Mayura 0.50, Gaj/Private 1.00) are in-app travel rates from one aggregator and are not in this dataset. **18 Jun 2026:** Wealth points expire after 24 months; 10X earn now applies from the first eligible transaction (was gated by ₹20,000 spend). | [IDFC FIRST rewards page](https://www.idfcfirst.bank.in/credit-card/benefits/rewards-points) (page text truncated in fetch; value from search summary); [IDFC Wealth T&C](https://www.idfcfirst.bank.in/content/dam/idfcfirstbank/pdf/Wealth-CC-Rewards-Structure-TnC-28-05-25-copy.pdf) (rev. 11 Jun 2026); [CHEQ](https://cheq.one/blog/idfc-first-credit-card-reward-points) (2026) |
| **IndusInd Reward Points** | Legend; *pending*: Pinnacle, Tiger, Pioneer, Platinum, etc. | 0.50 (cash credit, Legend) | 0.75 (vouchers / "pay with points"); KrisFlyer 4:1 ≈ 0.25–0.30 | **0.50** (M) | CardInsider (updated 15 Jul 2026) says "1 RP = ₹0.50 cash value", cash credit capped at 5,000 pts per statement cycle, ₹149 + GST per cash redemption. IndusInd's own blog and some aggregators say ₹0.75. Other IndusInd cards differ: Platinum/Tiger 0.40, Pinnacle 0.75, Pioneer 1.00 (single aggregator). InterMiles conversion ended 21 Jan 2025 and the InterMiles co-brand ended Aug 2024, so InterMiles stubs are stale. | [CardInsider Legend](https://cardinsider.com/indusind-bank/indusind-legend-credit-card/) (updated 15 Jul 2026); [CardAdvisor IndusInd](https://cardadvisor.in/banks/indusind-bank-credit-cards) (2026) |
| **Federal Reward Points** | Visa Celesta | 0.10 (cash to card account) | 0.25 (catalogue/portal) | **0.25** (M ⚠) | Federal's MITC (doc dated 07-09-2026 in its URL) reportedly values a point at ₹0.25, with cash-to-card at ₹0.10; I could not parse the PDF here. ₹99 + GST per redemption; min 250 points. | [Federal MITC PDF](https://www.federal.bank.in/documents/d/guest/mitc-07-09-2026-1-) (unparsed); [CardInsider Celesta](https://cardinsider.com/federal-bank/federal-bank-visa-celesta-credit-card/) (2026) |
| **Kotak Reward Points** | *pending*: most Kotak cards | 0.10 (cash) | 0.25 (vouchers/travel) | **0.25** (M) | Card-specific: UPI RuPay cash value cut ₹0.10→₹0.07 on **1 Jun 2025** (read on Kotak's own page); Royale Signature ₹0.20 from 1 Jun 2025. ₹99 + GST fee. | [Kotak UPI RuPay rewards page](https://www.kotak.bank.in/en/personal-banking/cards/credit-cards/kotak-upi-rupay-credit-card/rewards-redemption.html) (notice eff. 1 Jun 2025); [travelwith.cc Kotak](https://travelwith.cc/programs/kotak-reward-points) (2026) |
| **Kotak Air Miles** | *pending*: Kotak Air+ | 1.00 | 1.00 | **1.00** (M) | Fixed ₹1 on flights/hotels, min 200 miles, up to 80% of booking; expire after 3 years. | [Kotak program summary via travelwith.cc](https://travelwith.cc/programs/kotak-reward-points) (2026) |
| **AU Reward Points** | *pending*: Altura, Altura Plus, Zenith, Vetta, LIT, ixigo AU | 0.20 (e-vouchers) | 0.25 (most routes); ixigo AU converts to ixigo Money at 0.50 (closed loop); Zenith+ 1.00 | **0.25** (H) | AU's FAQ writes "0.25 paise", which can only mean ₹0.25. ₹99 + GST per redemption; min 200 points. ixigo AU: Apr 2026 devaluation cut the reward rate to 1.25%. | [CardAdvisor AU](https://cardadvisor.in/banks/au-small-finance-bank-credit-cards) (2026); [CardInsider ixigo AU](https://cardinsider.com/au-bank/ixigo-au-credit-card/) (2026) |
| **HSBC Reward Points** | *pending*: TravelOne, Premier; Live+ and RuPay Cashback are cashback | 0.25 (vouchers) | 0.70 Marriott, 1.20 KrisFlyer economy, ≈2.0 KrisFlyer business, 2.10 Accor; 1:1 on most partners | **0.60** for TravelOne/Premier (L) | Thin sourcing: all aggregator estimates. Transfers are mostly 1:1, which is why best values are high, but there is no confirmed fixed-rate cash route, so I used the Marriott/KrisFlyer-economy floor. Premier/Privé reportedly get ₹1 via Travel with Points; TravelOne gets less. | [PointsFly HSBC](https://pointsfly.ai/blog/hsbc-reward-points-redemption) (2026); [travelwith.cc HSBC](https://travelwith.cc/news/2026-12-06-hsbc-reward-points-valuation-down) (6 Dec 2026) |
| **Avios (IndusInd Avios Visa Infinite)** | *pending* | n/a | ≈1.00 | **1.00** (L) | Earns Avios directly; single-source value. | [CardAdvisor IndusInd](https://cardadvisor.in/banks/indusind-bank-credit-cards) (2026) |
| **RBL, Yes Bank** | ShopRite, Uni | n/a | n/a | none | Published cards are cashback only. RBL pending stubs have no benefits yet. | dataset |

## 2. Ready-to-paste TypeScript

Replaces `BANK_POINT_VALUE_INR`, `CARD_POINT_VALUE_INR` and `DEFAULT_MILE_VALUE_INR` in `src/lib/rewardValue.ts`. `DEFAULT_POINT_VALUE_INR` (0.25) is unchanged. Keys are the exact `name` strings in the data files.

```ts
/**
 * Typical redemption value of one reward point, by issuer (₹).
 * Basis: best fixed-rate route open to every holder (statement credit /
 * catalogue / issuer portal), not airline-transfer sweet spots.
 * Researched 27 Dec 2026; see docs/research/point-valuations.md.
 */
const BANK_POINT_VALUE_INR: Partial<Record<Bank, number>> = {
    [Bank.AXIS_BANK]: 0.2, // EDGE Reward Points
    [Bank.HDFC_BANK]: 0.2, // non-premium RP / CashPoints; premium cards overridden below
    [Bank.ICICI_BANK]: 0.25,
    [Bank.SBI_BANK]: 0.25,
    [Bank.IDFC_FIRST_BANK]: 0.25,
    [Bank.INDUSIND_BANK]: 0.5, // Legend cash credit; other IndusInd tiers vary (0.40-1.00)
    [Bank.RBL_BANK]: 0.25,
    [Bank.YES_BANK]: 0.25,
    [Bank.FEDERAL_BANK]: 0.25, // catalogue; cash-to-card is only 0.10
    [Bank.KOTAK_MAHINDRA_BANK]: 0.25, // vouchers/travel; cash is 0.07-0.10
    [Bank.AU_BANK]: 0.25,
    [Bank.BANK_OF_BARODA]: 0.25, // not researched: no cards in the dataset yet
    [Bank.HSBC_BANK]: 0.25, // cashback cards; points cards overridden below
};

/**
 * Per-card overrides for cards on a distinct reward currency. Keyed by exact
 * card name.
 */
const CARD_POINT_VALUE_INR: Record<string, number> = {
    // --- Axis ---
    // IndiGo BluChips: nominally ₹1, but independent tests find ₹0.54-0.87.
    'IndiGo Axis Bank Premium Credit Card': 0.65,
    'IndiGo Axis Bank Credit Card': 0.65, // pending stub
    // EDGE Miles: ₹1 on Travel EDGE / card bill (floor). Atlas transfers drop to
    // 2:1 (Group A) / 1:1 (Group B) on 1 Jan 2027, so ₹1 is also its best case.
    'Axis Bank Atlas Credit Card': 1,
    'Axis HORIZON Credit Card': 1,
    'Indianoil Premium Credit Card': 1, // pending stub; earns EDGE Miles (unverified)
    // Airtel Axis is cashback (1% base): ₹1 per unit. Data models it as points.
    'Airtel Axis Bank Credit Card': 1,
    // NOTE: IndianOil Axis and Axis Reserve earn EDGE *Reward Points* (₹0.20),
    // so they use the Axis bank default. The old ₹0.99 / ₹1 overrides are removed.

    // --- ICICI ---
    'MakeMyTrip ICICI Bank Credit Card': 1, // myCash, 1:1 at MMT
    'Adani One ICICI Bank Signature Credit Card': 1, // Adani Reward Point, closed loop (verify)
    'Adani One ICICI Bank Platinum Credit Card': 1,
    'Emeralde Private Metal Credit Card': 0.4, // statement-credit rate; iShop up to 1.0
    'Times Black ICICI Bank Credit Card': 0.4,
    'Emirates Skywards ICICI Bank Emeralde Credit Card': 0.5, // Skywards miles

    // --- HDFC (pending stubs) ---
    'Infinia Credit Card': 1, // SmartBuy flights/hotels fixed ₹1
    'Diners Club Black Credit Card': 1,
    'Diners Club Black Metal Edition Credit Card': 1,
    'Regalia Credit Card': 0.5, // SmartBuy ₹0.50
    'Regalia Gold Credit Card': 0.5,
    'Diners Club Privilege Credit Card': 0.5,

    // --- SBI (pending stubs) ---
    'SBI Card Miles Elite': 0.5, // Travel Credits: 0.50 portal/statement, 1.0 transfer
    'Krisflyer SBI Card Apex': 0.6, // KrisFlyer miles, no cash route

    // --- IndusInd (pending stubs) ---
    'Pinnacle Credit Card': 0.75,
    'IndusInd Bank Tiger Credit Card': 0.4,
    'Tiger Credit Card': 0.4,
    'Pioneer Heritage Credit Card': 1,
    'Avios Visa Infinite Credit Card': 1, // Avios
    'IndusInd Bank Avios Visa Infinite Credit Card': 1,

    // --- Kotak (pending stubs) ---
    'Kotak Air+ Credit Card': 1, // Air Miles, ₹1 on flights/hotels
    'Indigo Kotak Premium Credit Card': 0.65, // 6E Rewards / BluChips

    // --- HSBC (pending stubs) ---
    'TravelOne Credit Card': 0.6,
    'Premier Credit Card': 0.6,
};

/**
 * Generic airline mile (₹). Floor for an economy award on a mainstream
 * programme (KrisFlyer ≈ ₹0.50-0.60); aggregators quote ₹1.0-1.1 and
 * business-class redemptions go to ₹2+. Cards on a fixed-rate mile currency
 * (EDGE Miles, Air+) are in CARD_POINT_VALUE_INR.
 */
const DEFAULT_MILE_VALUE_INR = 0.6;
```

Two follow-ups for the code, not made here:

- `effectiveRatePct` uses `DEFAULT_MILE_VALUE_INR` for every `MILES` benefit and ignores `CARD_POINT_VALUE_INR`. If Atlas or Horizon are ever re-typed as `miles`, they'd get 0.6 instead of their override of 1. Fix: `CARD_POINT_VALUE_INR[card.name] ?? DEFAULT_MILE_VALUE_INR` in the miles branch. No published card uses the `miles` type today, so nothing is affected yet.
- `src/lib/__tests__/rewardValue.test.ts:50-55` asserts the IndiGo override is `1` and a 7-point benefit gives `7`. It will need to change to `0.65` and `4.55`.

## 3. What is most wrong today, and what changes

Ranks are among the 35 published cards by `headlineRate` (best non-General rate) and `baseRate` (General rate), computed from the logic in `rewardValue.ts` with the constants above. I did not re-run `netValue.ts`, which will move in the same direction.

### Overstated (current value too high)

| Card | Current → proposed ₹/pt | Effect |
|---|---|---|
| **IndianOil Axis Bank Credit Card** | 0.99 → 0.20 | Fuel rate **19.8% → 4%** (20 EDGE RP/₹100; and only on the first ₹5,000/month of IndianOil spend). Base rate 0.99% → 0.20%, rank **#15 → #32**. This is the worst error: the card earns Axis EDGE Reward Points, not a fuel-linked currency, and 19.8% sits just under the 20% `IMPLAUSIBLE_RATE_PCT` guard so validate:cards wouldn't catch it. |
| **Axis Bank Reserve Credit Card** | 1.00 → 0.20 | Base 1% → 0.2%, rank **#8 → #33**. Reserve earns EDGE Reward Points like Magnus. |
| **IndiGo Axis Bank Premium Credit Card** | 1.00 → 0.65 | Headline 7% → 4.55% (rank **#10 → #20**); base 2% → 1.3% (**#2 → #9**). |

### Understated (current value too low)

| Card | Current → proposed ₹/pt | Effect |
|---|---|---|
| **MakeMyTrip ICICI Bank Credit Card** | 0.25 → 1.00 | Travel 1.5% → 6%, rank **#22 → #12**; base 0.25% → 1% (**#28 → #15**). |
| **Adani One ICICI Bank Signature Credit Card** | 0.25 → 1.00 | Adani category 1.75% → 7% (**#20 → #10**); base 0.38% → 1.5% (**#22 → #7**). Same for the Platinum variant's base (**#23 → #8**). Depends on the ⚠ ₹1 reading. |
| **Airtel Axis Bank Credit Card** | 0.20 → 1.00 | Base 0.2% → 1% (**#33 → #10**). Still misses its 25%/10% Airtel tiers. |
| **Emeralde Private Metal Credit Card** | 0.25 → 0.40 | Base 1.5% → 2.4% (**#7 → #2**). See data warning below. |
| **Emirates Skywards ICICI Bank Emeralde Credit Card** | 0.25 → 0.50 | Base 0.5% → 1% (**#18 → #16**). |
| **Times Black ICICI Bank Credit Card** | 0.25 → 0.40 | Base 0.5% → 0.8% (**#17 → #19**, other cards moved up). |

### Confirmed correct (no change)

Axis default 0.20; ICICI 0.25; SBI 0.25; IDFC FIRST 0.25; Federal 0.25 (with 0.10 cash caveat); IndusInd 0.50; Atlas and Horizon 1.00 (as a floor). HDFC default 0.25 → 0.20 has no ranking effect today because every published HDFC card is cashback-typed.

### Data problems the valuations exposed (not changed; listed for whoever owns the data)

- **Magnus:** `General` carries both 12/200 and 35/200 (the second is the >₹1.5 L/month tier). `baseRate` picks 35/200 = **3.5%**, which is why Magnus ranks #1 on base rate; the usual-case rate is 1.2%. From 1 Jan 2027 that top tier becomes 24/200.
- **Emeralde Private Metal:** accruals of 6/100 across General, Groceries, Utilities, Education and Insurance look like a 6 per ₹200 figure written as per ₹100. At ₹1/pt it would be a 6% flat card. Verify the basis.
- **Reserve, REWARDS, Atlas:** Reserve mixes a "Travel 15" cashback with 1 RP/₹100; REWARDS has General 0.32/100; Atlas is typed as cashback while earning EDGE Miles. All three should be rechecked against Axis T&C.
- **Headline rate:** `headlineRate` picks percentage-type partner offers (e.g. 25% movie discounts on Rubyx, HPCL Coral, Manchester United, Adani One Platinum) as the "headline", so those cards rank #2–#5 on headline regardless of any point value.
- **Stale co-brands:** InterMiles IndusInd/HDFC stubs refer to a programme IndusInd stopped converting to on 21 Jan 2025. Axis Vistara stubs refer to a programme merged into Air India.

## 4. Source list (all accessed 27 Dec 2026)

Bank pages read directly: Kotak UPI RuPay rewards page (notice eff. 1 Jun 2025). Bank pages that returned search-snippet summaries only (full text not readable here): IDFC FIRST rewards page and Wealth T&C (rev. 11 Jun 2026), Federal Bank MITC (07-09-2026), ICICI MMT T&C PDF.

Aggregators and communities (publish/update date where stated):
- CardAdvisor: [what your points are worth](https://cardadvisor.in/articles/what-your-credit-card-points-are-worth-in-rupees-2026) (upd. 12 Dec 2026), [EDGE Miles vs Reward Points](https://cardadvisor.in/articles/axis-edge-miles-vs-edge-reward-points-2026), [HDFC transfers](https://cardadvisor.in/articles/hdfc-reward-points-transfer-guide)
- travelwith.cc: [Atlas devaluation](https://travelwith.cc/news/2026-12-01-axis-atlas-devaluation-group-a-transfers-fall-from-12-to-21) (1 Dec 2026), [Magnus devaluation](https://travelwith.cc/news/2026-12-01-axis-magnus-devaluation-earn-above-15-lakh-falls-from-35-to) (1 Dec 2026), [HSBC](https://travelwith.cc/news/2026-12-06-hsbc-reward-points-valuation-down) (6 Dec 2026), [Kotak](https://travelwith.cc/programs/kotak-reward-points), [Skywards](https://travelwith.cc/programs/emirates-skywards)
- CardMaven: [BluChips](https://cardmaven.in/indigo-bluchip-loyalty-program-guide/) (route checks 17 Dec 2026), [Atlas 2027](https://cardmaven.in/axis-atlas-devaluation-january-2027/), [Airtel Axis](https://cardmaven.in/airtel-axis-bank-credit-card/)
- PointsHub: [BluChip value](https://pointshub.xyz/valuations/what-are-indigo-bluchips-worth) (Nov 2026)
- PointsFly: [ICICI points](https://pointsfly.ai/blog/icici-reward-points) (4 Nov 2026), [HSBC redemption](https://pointsfly.ai/blog/hsbc-reward-points-redemption)
- CardInsider: [IndusInd Legend](https://cardinsider.com/indusind-bank/indusind-legend-credit-card/) (15 Jul 2026), [Adani One Signature](https://cardinsider.com/icici-bank/adani-one-signature-credit-card/) (3 Apr 2026), [Federal Celesta](https://cardinsider.com/federal-bank/federal-bank-visa-celesta-credit-card/), [ixigo AU](https://cardinsider.com/au-bank/ixigo-au-credit-card/)
- Technofino: [HDFC earn change eff. 15 May 2026](https://technofino.in/community/threads/hdfc-reward-points-on-200-per-transaction-instead-of-150.47879/), [Adani One launch thread](https://technofino.in/community/threads/icici-bank-adani-one-credit-cards-full-details.27377/)
- Others: [CardExpress SmartBuy cap](https://cardexpress.in/articles/hdfc-smartbuy-voucher-rewards-capped-3000-devaluation-2026) (Jul 2026), [Book1a SmartBuy](https://book1a.com/blog/hdfc-smartbuy-voucher-devaluation-the-end-of-the-easy-voucher-game/), [CardTrail SBI](https://cardtrail.in/rewards/sbi-reward-points-redemption-guide/), [Magnify SBI Miles Elite](https://magnify.club/guides/sbi-miles-elite-credit-card-review/), [points.casa updates](https://points.casa/credit-cards/updates/), [CreditSmart Airtel Axis](https://creditsmart.in/airtel-axis-bank-credit-card/), [CardsXP MMT ICICI](https://www.cardsxp.com/makemytrip-icici-credit-card-review-2026/), [PickMyCard Regalia Gold](https://www.pickmycard.in/blog/hdfc-regalia-gold-devaluation-2026)

Not found in search: CardExpert pages for these currencies. Search did not surface them.
