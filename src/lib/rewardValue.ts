/**
 * Reward normalisation.
 *
 * `benefit.value` is not a single unit: for cashback it is a percentage, for
 * reward_points/miles it is an accrual per ₹100 spent (or per `perInr`, where a
 * bank quotes a different basis). Comparing those numbers directly (as the UI
 * used to) is meaningless — "20 points per ₹100" is worth ~5%, not 20%.
 *
 * This module converts every rate-like benefit to a single comparable unit:
 * effective return as a percentage of spend.
 *
 *   effectiveRatePct = accrual × ₹-per-unit × 100 / basis
 *
 * The ₹-per-point figures below are ESTIMATES of typical redemption value, not
 * scraped facts. They are the single place to tune reward maths, and the UI
 * labels anything derived from them as an estimate.
 */

import { Bank, BenefitType, type Benefit, type CreditCard } from '@/types/creditcard';

/** Fallback when neither the card nor its bank has a known point value. */
export const DEFAULT_POINT_VALUE_INR = 0.25;

/**
 * Typical redemption value of one reward point, by issuer (₹).
 * Basis: best fixed-rate route open to every holder (statement credit /
 * catalogue / issuer portal), not airline-transfer sweet spots.
 * Researched 27 Dec 2026; sources and confidence in docs/research/point-valuations.md.
 */
const BANK_POINT_VALUE_INR: Partial<Record<Bank, number>> = {
    [Bank.AXIS_BANK]: 0.2, // EDGE Reward Points, catalogue/voucher rate (CardAdvisor, Dec 2026)
    [Bank.HDFC_BANK]: 0.2, // non-premium RP / CashPoints; premium cards overridden below
    [Bank.ICICI_BANK]: 0.25, // ICICI catalogue/voucher rate (PointsFly, Nov 2026)
    [Bank.SBI_BANK]: 0.25, // 4 RP = ₹1 (CardTrail, 2026)
    [Bank.IDFC_FIRST_BANK]: 0.25, // IDFC rewards page / Wealth T&C
    [Bank.INDUSIND_BANK]: 0.5, // Legend cash credit (CardInsider); other tiers vary 0.40-1.00
    [Bank.RBL_BANK]: 0.25, // not researched: published RBL cards are cashback
    [Bank.YES_BANK]: 0.25, // not researched: published Yes cards are cashback
    [Bank.FEDERAL_BANK]: 0.25, // catalogue; cash-to-card only 0.10. Low confidence: MITC unread
    [Bank.KOTAK_MAHINDRA_BANK]: 0.25, // vouchers/travel; cash is 0.07-0.10
    [Bank.AU_BANK]: 0.25, // AU FAQ "0.25 paise" = ₹0.25
    [Bank.BANK_OF_BARODA]: 0.25, // not researched: no cards in the dataset yet
    [Bank.HSBC_BANK]: 0.25, // cashback cards; points cards overridden below
};

/**
 * Per-card overrides for cards on a distinct reward currency (co-brand points,
 * airline miles). Keyed by card name, but matched on the product words in it
 * (see `findOverride`), because each source names the same card differently:
 * "Infinia Credit Card" must also cover "HDFC Bank Infinia Credit Card (Metal
 * Edition)". Applies to both reward_points and miles benefits.
 */
const CARD_POINT_VALUE_INR: Record<string, number> = {
    // --- Axis ---
    // IndiGo BluChips: nominally ₹1, independent tests find ₹0.54-0.87 (CardMaven, PointsHub).
    'IndiGo Axis Bank Premium Credit Card': 0.65,
    'IndiGo Axis Bank Credit Card': 0.65, // pending stub
    // EDGE Miles: ₹1 on Travel EDGE / card bill (floor; Axis page unconfirmed). Atlas
    // transfers drop to 2:1 / 1:1 on 1 Jan 2027, so ₹1 is also its best case.
    'Axis Bank Atlas Credit Card': 1,
    'Axis HORIZON Credit Card': 1,
    'Indianoil Premium Credit Card': 1, // pending stub; earns EDGE Miles (unverified)
    // Airtel Axis pays 1% cashback on other spend; data models it as 1 point/₹100.
    'Airtel Axis Bank Credit Card': 1,
    // IndianOil Axis and Axis Reserve earn EDGE Reward Points (₹0.20), so they use
    // the Axis default. Their old ₹0.99 / ₹1 overrides were wrong.

    // --- ICICI ---
    'MakeMyTrip ICICI Bank Credit Card': 1, // myCash, ₹1 at MMT checkout (ICICI terms)
    // Adani Reward Points, closed loop. Low confidence: sources say ₹0.25-1; verify MITC.
    'Adani One ICICI Bank Signature Credit Card': 1,
    'Adani One ICICI Bank Platinum Credit Card': 1,
    'Emeralde Private Metal Credit Card': 0.4, // statement-credit rate; iShop up to ₹1
    'Times Black ICICI Bank Credit Card': 0.4, // statement-credit rate; iShop up to ₹1
    'Emirates Skywards ICICI Bank Emeralde Credit Card': 0.5, // Skywards miles planning value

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

    // --- IndusInd (pending stubs). Low confidence: single aggregator. ---
    'Pinnacle Credit Card': 0.75,
    'IndusInd Bank Tiger Credit Card': 0.4,
    'Tiger Credit Card': 0.4,
    'Pioneer Heritage Credit Card': 1,
    'Avios Visa Infinite Credit Card': 1, // Avios
    'IndusInd Bank Avios Visa Infinite Credit Card': 1,

    // --- Kotak (pending stubs) ---
    'Kotak Air+ Credit Card': 1, // Air Miles, ₹1 on flights/hotels
    'Indigo Kotak Premium Credit Card': 0.65, // 6E Rewards / BluChips

    // --- HSBC (pending stubs). Low confidence: aggregator estimates, no fixed cash route. ---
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

/** Benefit types whose `value` is already a percentage of spend. */
const PERCENTAGE_TYPES: ReadonlySet<BenefitType> = new Set([
    BenefitType.CASHBACK,
    BenefitType.DISCOUNT,
    BenefitType.REBATE,
    BenefitType.WAIVER,
    BenefitType.REIMBURSEMENT,
]);

/** Benefit types whose `value` is a per-₹100 accrual of a reward currency. */
const ACCRUAL_TYPES: ReadonlySet<BenefitType> = new Set([
    BenefitType.REWARD_POINTS,
    BenefitType.MILES,
]);

/**
 * Anything above this effective rate is almost certainly a unit mix-up in the
 * source data rather than a real return. Surfaced by validate:cards.
 */
export const IMPLAUSIBLE_RATE_PCT = 20;

/**
 * Benefit types that genuinely return value on ordinary spend, and so belong in
 * a net-value estimate.
 *
 * DISCOUNT is excluded on purpose: "30% off dining" is a partner offer at
 * selected merchants with its own ceiling, not a 30% return on everything you
 * spend on food. Counting it made a ₹12,500-fee card look like the best card for
 * a ₹6,000/month dining budget.
 */
const SPEND_RETURN_TYPES: ReadonlySet<BenefitType> = new Set([
    BenefitType.CASHBACK,
    BenefitType.REWARD_POINTS,
    BenefitType.MILES,
    BenefitType.REBATE,
    BenefitType.WAIVER,
    BenefitType.REIMBURSEMENT,
]);

export function isSpendReturn(benefit: Benefit): boolean {
    return SPEND_RETURN_TYPES.has(benefit.type);
}

/** Words in a card name that identify the issuer rather than the product. */
const ISSUER_WORDS: Record<string, Bank> = {
    axis: Bank.AXIS_BANK, hdfc: Bank.HDFC_BANK, icici: Bank.ICICI_BANK, sbi: Bank.SBI_BANK,
    kotak: Bank.KOTAK_MAHINDRA_BANK, indusind: Bank.INDUSIND_BANK, hsbc: Bank.HSBC_BANK,
    idfc: Bank.IDFC_FIRST_BANK, rbl: Bank.RBL_BANK, federal: Bank.FEDERAL_BANK,
};
const GENERIC_WORDS = new Set(['credit', 'card', 'bank', 'the', 'of', 'edition', 'first']);

/** "HDFC Bank Infinia Credit Card (Metal Edition)" → ["infinia", "metal"]. */
function productWords(name: string): string[] {
    return name
        .toLowerCase()
        .split(/[^a-z0-9+]+/)
        .filter((w) => w && !GENERIC_WORDS.has(w) && !(w in ISSUER_WORDS));
}

const OVERRIDES = Object.entries(CARD_POINT_VALUE_INR).map(([name, value]) => ({
    value,
    words: productWords(name),
    // An override that names its issuer ("Times Black ICICI…") only applies to that issuer.
    bank: name.toLowerCase().split(/[^a-z0-9]+/).map((w) => ISSUER_WORDS[w]).find(Boolean),
}));

/**
 * The override whose product words all appear in the card's name; the most
 * specific one wins ("Indigo Premium" beats "Indigo").
 */
function findOverride(card: Pick<CreditCard, 'name' | 'bankName'>): number | undefined {
    const exact = CARD_POINT_VALUE_INR[card.name];
    if (exact != null) return exact;
    const words = new Set(productWords(card.name));
    let best: (typeof OVERRIDES)[number] | undefined;
    for (const o of OVERRIDES) {
        if (o.words.length === 0 || (o.bank && o.bank !== card.bankName)) continue;
        if (!o.words.every((w) => words.has(w))) continue;
        if (!best || o.words.length > best.words.length) best = o;
    }
    return best?.value;
}

export function pointValueInr(card: Pick<CreditCard, 'name' | 'bankName'>): number {
    return findOverride(card) ?? BANK_POINT_VALUE_INR[card.bankName] ?? DEFAULT_POINT_VALUE_INR;
}

/**
 * Effective return of a benefit as a percentage of spend, or `null` for
 * benefits that are not a rate at all (vouchers, flat amounts).
 */
export const DEFAULT_ACCRUAL_BASIS_INR = 100;

/** Rupees the benefit's accrual is quoted per. */
export function accrualBasisInr(benefit: Benefit): number {
    const basis = benefit.perInr;
    return basis != null && Number.isFinite(basis) && basis > 0 ? basis : DEFAULT_ACCRUAL_BASIS_INR;
}

export function effectiveRatePct(
    benefit: Benefit,
    card: Pick<CreditCard, 'name' | 'bankName'>,
): number | null {
    if (!Number.isFinite(benefit.value) || benefit.value <= 0) return null;
    if (PERCENTAGE_TYPES.has(benefit.type)) return benefit.value;
    if (!ACCRUAL_TYPES.has(benefit.type)) return null; // VOUCHER / FIXED: an amount, not a rate.

    const unitValue =
        benefit.type === BenefitType.MILES
            ? (CARD_POINT_VALUE_INR[card.name] ?? DEFAULT_MILE_VALUE_INR)
            : pointValueInr(card);
    // points-per-basis × ₹-per-point, restated as a percentage of spend.
    return (benefit.value * unitValue * DEFAULT_ACCRUAL_BASIS_INR) / accrualBasisInr(benefit);
}

/** True when the displayed rate is derived from an estimated point value. */
export function isEstimatedRate(benefit: Benefit): boolean {
    return ACCRUAL_TYPES.has(benefit.type);
}

export interface RatedBenefit {
    benefit: Benefit;
    ratePct: number;
}

/** All rate-bearing benefits of a card, best first. */
export function ratedBenefits(card: CreditCard): RatedBenefit[] {
    return card.benefits
        .map((benefit) => ({ benefit, ratePct: effectiveRatePct(benefit, card) }))
        .filter((r): r is RatedBenefit => r.ratePct != null)
        .sort((a, b) => b.ratePct - a.ratePct);
}

/**
 * Highest effective rate on the card, ignoring the base/General rate. Partner
 * discounts ("10% off movies") are excluded — they're merchant offers, not what
 * the card earns, and they made "best rate" misleading.
 */
export function headlineRate(card: CreditCard): RatedBenefit | null {
    const rated = ratedBenefits(card).filter((r) => isSpendReturn(r.benefit));
    return rated.find((r) => r.benefit.category !== 'General') ?? rated[0] ?? null;
}

/**
 * Base earn rate that applies to uncategorised spend. Several General entries of
 * the same type are spend tiers ("12 points per ₹200 up to ₹1.5L, 35 above"), so
 * take the lowest of them, as netValue does, not the high-spend tier.
 */
export function baseRate(card: CreditCard): RatedBenefit | null {
    const general = ratedBenefits(card).filter((r) => r.benefit.category === 'General');
    if (general.length === 0) return null;
    const tiers = general.filter((r) => r.benefit.type === general[0].benefit.type);
    return tiers[tiers.length - 1];
}

export function formatRatePct(ratePct: number): string {
    const rounded = Math.round(ratePct * 100) / 100;
    return `${rounded}%`;
}
