/**
 * Deterministic net-value engine.
 *
 * Given a monthly spend profile, estimate what a card is actually worth over a
 * year: rewards earned (respecting published caps) minus the fee you pay
 * (respecting spend-based waivers). This is the ranking signal the app should
 * trust — an LLM is used only to explain results, never to do this arithmetic.
 */

import type { Benefit, CreditCard } from '@/types/creditcard';
import { categoryChain } from '@/lib/categories';
import { effectiveRatePct, isSpendReturn } from '@/lib/rewardValue';
import { feeAmount, isKnownFee } from '@/lib/fees';

/**
 * Highest rate we'll credit to an uncapped benefit.
 *
 * Accelerated rates in this market are almost always capped; when a card
 * advertises 10%+ with no published ceiling, it's either a limited-time offer or
 * a cap we failed to scrape. Assuming it applies to every rupee of a category
 * produces confidently wrong numbers, so uncapped rates above this are counted
 * at the ceiling and the estimate is flagged as assumption-bound.
 */
export const UNCAPPED_RATE_CEILING_PCT = 10;

/** Monthly spend in ₹, keyed by canonical category. */
export type SpendProfile = Record<string, number>;

export interface CategoryEarning {
    category: string;
    monthlySpendInr: number;
    ratePct: number;
    /** Benefit the rate came from — may be a broader category than the spend. */
    matchedCategory: string;
    annualValueInr: number;
    /** True when a published cap limited the earning. */
    capped: boolean;
    /** True when an unpublished cap was assumed via UNCAPPED_RATE_CEILING_PCT. */
    rateLimited: boolean;
    /** True when the category has rate tiers and the base tier was assumed. */
    tiered: boolean;
}

export interface NetValueEstimate {
    annualRewardInr: number;
    /** Fee actually charged after any spend-based waiver. */
    effectiveAnnualFeeInr: number;
    annualFeeInr: number;
    joiningFeeInr: number;
    waiverApplied: boolean;
    /** Rewards − effective annual fee. */
    netAnnualValueInr: number;
    /** Year one also absorbs the joining fee. */
    firstYearValueInr: number;
    breakdown: CategoryEarning[];
    /** Some inputs were unknown (e.g. unlisted annual fee) — show a caveat. */
    hasUnknownFees: boolean;
    /** An uncapped high rate was trimmed to the ceiling; treat as approximate. */
    hasAssumedCaps: boolean;
}

export function totalMonthlySpend(profile: SpendProfile): number {
    return Object.values(profile).reduce((sum, v) => sum + (Number.isFinite(v) ? v : 0), 0);
}

export function hasSpend(profile: SpendProfile): boolean {
    return totalMonthlySpend(profile) > 0;
}

interface Match {
    ratePct: number;
    benefit: Benefit;
    /** The category had several rate tiers; the base one was assumed. */
    tiered: boolean;
}

/**
 * Best benefit on the card that applies to spend in `category`, considering the
 * category's generalisation chain (Amazon spend matches an "Online Shopping"
 * benefit, and everything falls back to "General").
 */
function bestMatch(card: CreditCard, category: string): Match | null {
    const chain = new Set(categoryChain(category));

    const applicable = card.benefits
        // Partner discounts and one-off vouchers are not returns on spend.
        .filter((benefit) => chain.has(benefit.category) && isSpendReturn(benefit))
        .map((benefit) => ({ benefit, ratePct: effectiveRatePct(benefit, card) }))
        .filter((entry): entry is { benefit: Benefit; ratePct: number } => entry.ratePct != null);

    if (applicable.length === 0) return null;

    // Best category wins (Dining 5% beats General 1% for a Swiggy spend)…
    const winner = applicable.reduce((a, b) => (b.ratePct > a.ratePct ? b : a), applicable[0]);

    // …but within that category, several entries of the same type are a tier
    // structure ("12 points per ₹200 up to ₹1.5L, 35 above"). The thresholds
    // aren't captured, so assume the base tier rather than the headline one.
    const sameCategory = applicable.filter(
        (entry) =>
            entry.benefit.category === winner.benefit.category &&
            entry.benefit.type === winner.benefit.type,
    );
    const base = sameCategory.reduce((a, b) => (b.ratePct < a.ratePct ? b : a), sameCategory[0]);

    return { ...base, tiered: sameCategory.length > 1 };
}

function monthlyCap(benefit: Benefit): number {
    if (benefit.capPerMonthInr != null) return benefit.capPerMonthInr;
    if (benefit.capPerYearInr != null) return benefit.capPerYearInr / 12;
    return Number.POSITIVE_INFINITY;
}

export function estimateNetValue(card: CreditCard, profile: SpendProfile): NetValueEstimate {
    const breakdown: CategoryEarning[] = [];
    // Cap left per benefit this month. Several categories can fall back to the
    // same benefit (Groceries and General both landing on General), and the
    // published cap covers all of them together, not each one.
    const capLeft = new Map<Benefit, number>();

    for (const [category, monthlySpendInr] of Object.entries(profile)) {
        if (!Number.isFinite(monthlySpendInr) || monthlySpendInr <= 0) continue;
        const match = bestMatch(card, category);
        if (!match) continue;

        const cap = monthlyCap(match.benefit);
        // With no published cap, don't extrapolate a headline rate across every
        // rupee of the category.
        const rateLimited = !Number.isFinite(cap) && match.ratePct > UNCAPPED_RATE_CEILING_PCT;
        const ratePct = rateLimited ? UNCAPPED_RATE_CEILING_PCT : match.ratePct;

        const uncapped = (monthlySpendInr * ratePct) / 100;
        const remaining = capLeft.get(match.benefit) ?? cap;
        const monthlyValue = Math.min(uncapped, remaining);
        capLeft.set(match.benefit, remaining - monthlyValue);

        breakdown.push({
            category,
            monthlySpendInr,
            ratePct,
            matchedCategory: match.benefit.category,
            annualValueInr: monthlyValue * 12,
            capped: monthlyValue < uncapped,
            rateLimited,
            tiered: match.tiered,
        });
    }

    const annualRewardInr = breakdown.reduce((sum, b) => sum + b.annualValueInr, 0);
    const annualFeeInr = feeAmount(card.feesAndCharges.annual);
    const joiningFeeInr = feeAmount(card.feesAndCharges.joining);

    const waiverThreshold = card.feesAndCharges.annualFeeWaiver?.minAnnualSpendInr;
    const annualSpend = totalMonthlySpend(profile) * 12;
    const waiverApplied = waiverThreshold != null && annualSpend >= waiverThreshold;
    const effectiveAnnualFeeInr = waiverApplied ? 0 : annualFeeInr;

    const netAnnualValueInr = annualRewardInr - effectiveAnnualFeeInr;

    return {
        annualRewardInr,
        effectiveAnnualFeeInr,
        annualFeeInr,
        joiningFeeInr,
        waiverApplied,
        netAnnualValueInr,
        firstYearValueInr: netAnnualValueInr - joiningFeeInr,
        breakdown: breakdown.sort((a, b) => b.annualValueInr - a.annualValueInr),
        hasUnknownFees:
            !isKnownFee(card.feesAndCharges.annual) || !isKnownFee(card.feesAndCharges.joining),
        hasAssumedCaps: breakdown.some((b) => b.rateLimited || b.tiered),
    };
}

export function rankByNetValue(
    cards: CreditCard[],
    profile: SpendProfile,
): { card: CreditCard; estimate: NetValueEstimate }[] {
    return cards
        .map((card) => ({ card, estimate: estimateNetValue(card, profile) }))
        .sort((a, b) => b.estimate.netAnnualValueInr - a.estimate.netAnnualValueInr);
}

export function formatSignedInr(value: number): string {
    const rounded = Math.round(value);
    const sign = rounded < 0 ? '−' : '';
    return `${sign}₹${Math.abs(rounded).toLocaleString('en-IN')}`;
}
