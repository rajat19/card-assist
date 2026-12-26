import { describe, expect, it } from 'vitest';
import { bestForByCard } from '@/lib/bestFor';
import { matchesQuickFilters } from '@/lib/quickFilters';
import { Bank, BenefitType, CardNetwork, CardType, type Benefit, type CreditCard } from '@/types/creditcard';

const card = (name: string, benefits: Partial<Benefit>[], extra: Partial<CreditCard> = {}): CreditCard => ({
    name,
    bankName: Bank.HDFC_BANK,
    cardType: CardType.REGULAR,
    link: '',
    benefits: benefits.map((b) => ({ category: 'General', type: BenefitType.CASHBACK, value: 1, ...b })),
    feesAndCharges: {
        annual: { value: 500, type: 'fixed' },
        joining: { value: 500, type: 'fixed' },
        cashWithdrawal: { value: null, type: 'fixed' },
        forex: { value: 3.5, type: 'percentage' },
    },
    ...extra,
});

describe('bestForByCard', () => {
    it('labels the top 3 per category, keeping only each card\'s strongest label', () => {
        const cards = [
            card('A', [{ category: 'Dining', value: 10 }, { category: 'Fuel', value: 2 }]),
            card('B', [{ category: 'Dining', value: 8 }]),
            card('C', [{ category: 'Dining', value: 6 }]),
            card('D', [{ category: 'Dining', value: 5 }, { category: 'Fuel', value: 1 }]),
            card('E', [{ category: 'Dining', value: 50 }]), // implausible: a data error
            card('F', [{ category: 'Dining', value: 30, type: BenefitType.DISCOUNT }]), // not a spend return
            card('G', [{ category: 'General', value: 5 }]),
        ];
        const best = bestForByCard(cards);
        expect(best.get('A')).toEqual({ category: 'Dining', rank: 1, ratePct: 10 });
        expect(best.get('C')?.rank).toBe(3);
        // D misses Dining's top 3 but is #2 for Fuel.
        expect(best.get('D')).toEqual({ category: 'Fuel', rank: 2, ratePct: 1 });
        expect(best.has('E')).toBe(false);
        expect(best.has('F')).toBe(false);
        expect(best.has('G')).toBe(false);
    });
});

describe('matchesQuickFilters', () => {
    const free = card('Free RuPay', [], {
        networks: [CardNetwork.RUPAY],
        feesAndCharges: { ...card('x', []).feesAndCharges, annual: { value: 0, type: 'fixed' } },
    });
    const unknownFee = card('Unknown', [], {
        feesAndCharges: { ...card('x', []).feesAndCharges, annual: { value: null, type: 'fixed' } },
    });

    it('combines active filters with AND', () => {
        expect(matchesQuickFilters(free, ['lifetimeFree', 'rupay'])).toBe(true);
        expect(matchesQuickFilters(free, ['lifetimeFree', 'lounge'])).toBe(false);
        expect(matchesQuickFilters(free, [])).toBe(true);
    });

    it('never treats an unlisted fee as free', () => {
        expect(matchesQuickFilters(unknownFee, ['lifetimeFree'])).toBe(false);
    });
});
