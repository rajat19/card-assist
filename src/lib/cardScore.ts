/**
 * CardAssist score: one 0–100 number for "how good is this card in general",
 * used as the default ranking and the at-a-glance summary on each card.
 *
 * It is deliberately simple and fully explainable — every point is attributable
 * to one published fact, and the breakdown is shown to the user. When someone
 * enters their own spending, rank by `netValue` instead: that is the answer for
 * *them*; this is the answer for an average spender.
 *
 *   Rewards  45  base rate on everyday spend (30) + best category rate (15)
 *   Fees     30  annual fee, halved when a spend-based waiver exists
 *   Travel   15  lounge visits per year, domestic (8) + international (7)
 *   Forex    10  markup on foreign spends
 *
 * Unknown inputs score at half marks and are listed in `missing`, so a card is
 * neither rewarded nor buried for data we simply don't have.
 */

import type { CreditCard } from '@/types/creditcard';
import { baseRate, formatRatePct, headlineRate } from '@/lib/rewardValue';
import { UNCAPPED_RATE_CEILING_PCT } from '@/lib/netValue';

export interface ScorePart {
    key: 'rewards' | 'fees' | 'travel' | 'forex';
    label: string;
    points: number;
    max: number;
    detail: string;
}

export interface CardScore {
    total: number;
    parts: ScorePart[];
    /** Inputs that were unpublished and scored at half marks. */
    missing: string[];
}

/** Base rate at which "everyday spend" earns full marks. */
const FULL_BASE_RATE_PCT = 2;
/** Annual fee at (or above) which the fee component scores zero. */
const ZERO_SCORE_FEE_INR = 10_000;
/** Forex markups that score full and zero marks. */
const BEST_FOREX_PCT = 1;
const WORST_FOREX_PCT = 3.5;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const round1 = (x: number) => Math.round(x * 10) / 10;

export function scoreCard(card: CreditCard): CardScore {
    const missing: string[] = [];
    const parts: ScorePart[] = [];

    // ── Rewards ──────────────────────────────────────────────────────────────
    const base = baseRate(card)?.ratePct ?? 0;
    const best = headlineRate(card);
    // An uncapped 25% headline isn't 25% of anyone's spend; same ceiling as netValue.
    const bestPct = Math.min(best?.ratePct ?? base, UNCAPPED_RATE_CEILING_PCT);
    const rewards = 30 * clamp01(base / FULL_BASE_RATE_PCT) + 15 * clamp01(bestPct / UNCAPPED_RATE_CEILING_PCT);
    parts.push({
        key: 'rewards',
        label: 'Rewards',
        points: rewards,
        max: 45,
        detail: best && best.benefit.category !== 'General'
            ? `${formatRatePct(base)} on everyday spend, up to ${formatRatePct(best.ratePct)} on ${best.benefit.category}`
            : `${formatRatePct(base)} on everyday spend`,
    });

    // ── Fees ─────────────────────────────────────────────────────────────────
    const annual = card.feesAndCharges.annual.value;
    const waivable = card.feesAndCharges.annualFeeWaiver?.minAnnualSpendInr != null;
    let fees: number;
    let feeDetail: string;
    if (annual == null) {
        fees = 15;
        feeDetail = 'Annual fee not listed';
        missing.push('annual fee');
    } else {
        const effective = waivable ? annual / 2 : annual;
        fees = 30 * (1 - clamp01(effective / ZERO_SCORE_FEE_INR));
        feeDetail = annual === 0
            ? 'No annual fee'
            : `₹${annual.toLocaleString('en-IN')} a year${waivable ? ', waivable on spend' : ''}`;
    }
    parts.push({ key: 'fees', label: 'Fees', points: fees, max: 30, detail: feeDetail });

    // ── Travel ───────────────────────────────────────────────────────────────
    // No lounge entry means none published; most entry cards genuinely have none.
    const domestic = card.lounge?.domestic?.quantity ?? 0;
    const international = card.lounge?.international?.quantity ?? 0;
    const travel = 8 * clamp01(domestic / 8) + 7 * clamp01(international / 4);
    parts.push({
        key: 'travel',
        label: 'Lounges',
        points: travel,
        max: 15,
        detail: domestic || international
            ? [domestic && `${domestic} domestic`, international && `${international} international`].filter(Boolean).join(' + ') + ' a year'
            : 'No lounge access listed',
    });

    // ── Forex ────────────────────────────────────────────────────────────────
    const forex = card.feesAndCharges.forex;
    let forexPts: number;
    let forexDetail: string;
    // Forex is always a percentage, whatever `type` the scrape recorded.
    if (forex.value == null) {
        forexPts = 5;
        forexDetail = 'Forex markup not listed';
        missing.push('forex markup');
    } else {
        forexPts = 10 * clamp01((WORST_FOREX_PCT - forex.value) / (WORST_FOREX_PCT - BEST_FOREX_PCT));
        forexDetail = `${forex.value}% forex markup`;
    }
    parts.push({ key: 'forex', label: 'Forex', points: forexPts, max: 10, detail: forexDetail });

    const total = Math.round(parts.reduce((sum, p) => sum + p.points, 0));
    return { total, parts: parts.map((p) => ({ ...p, points: round1(p.points) })), missing };
}

/** Colour band for the score badge. */
export function scoreTone(total: number): 'great' | 'good' | 'fair' | 'weak' {
    if (total >= 70) return 'great';
    if (total >= 55) return 'good';
    if (total >= 40) return 'fair';
    return 'weak';
}
