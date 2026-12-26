import { CATEGORIES } from '@/lib/categories';
import { IMPLAUSIBLE_RATE_PCT, isSpendReturn, ratedBenefits } from '@/lib/rewardValue';
import type { CreditCard } from '@/types/creditcard';

export interface BestFor {
    category: string;
    /** 1-based rank among all cards for this category. */
    rank: number;
    ratePct: number;
}

const TOP_N = 3;

/**
 * For each canonical category (General excluded: it's the base rate), the top
 * cards by spend-return rate in that category get a "Best for X" label. A card
 * keeps only its strongest label: best rank, then highest rate.
 * Rates above IMPLAUSIBLE_RATE_PCT are data errors and never win a label.
 */
export function bestForByCard(cards: CreditCard[]): Map<string, BestFor> {
    const byCategory = new Map<string, { name: string; ratePct: number }[]>();
    for (const card of cards) {
        const seen = new Set<string>();
        // ratedBenefits is best-first, so the first hit per category is the card's rate there.
        for (const { benefit, ratePct } of ratedBenefits(card)) {
            const { category } = benefit;
            if (category === 'General' || seen.has(category) || !isSpendReturn(benefit)) continue;
            if (ratePct > IMPLAUSIBLE_RATE_PCT) continue;
            seen.add(category);
            const list = byCategory.get(category) ?? [];
            list.push({ name: card.name, ratePct });
            byCategory.set(category, list);
        }
    }

    const result = new Map<string, BestFor>();
    for (const category of CATEGORIES) {
        const ranked = (byCategory.get(category) ?? [])
            .sort((a, b) => b.ratePct - a.ratePct || a.name.localeCompare(b.name))
            .slice(0, TOP_N);
        ranked.forEach(({ name, ratePct }, i) => {
            const label = { category, rank: i + 1, ratePct };
            const current = result.get(name);
            if (!current || label.rank < current.rank || (label.rank === current.rank && ratePct > current.ratePct)) {
                result.set(name, label);
            }
        });
    }
    return result;
}
