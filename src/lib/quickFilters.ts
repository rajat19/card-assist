import { CardNetwork, type CreditCard } from '@/types/creditcard';
import type { CardFilters } from '@/components/CardFilters';

/** Sidebar filters with nothing selected; fee ranges span the catalogue. */
export function defaultFilters(ceilings: { joining: number; annual: number }): CardFilters {
    return {
        banks: [],
        cardTypes: [],
        joiningFeeRange: [0, ceilings.joining],
        annualFeeRange: [0, ceilings.annual],
        benefitCategories: [],
    };
}

export const QUICK_FILTERS = [
    { key: 'lifetimeFree', label: 'Lifetime free', test: (c: CreditCard) => c.feesAndCharges.annual.value === 0 },
    {
        key: 'lounge',
        label: 'Lounge access',
        test: (c: CreditCard) => (c.lounge?.domestic?.quantity ?? 0) + (c.lounge?.international?.quantity ?? 0) > 0,
    },
    {
        key: 'lowForex',
        label: 'Low forex (≤2%)',
        // A fixed forex fee isn't a markup, and an unlisted one isn't low.
        test: ({ feesAndCharges: { forex } }: CreditCard) =>
            forex.type === 'percentage' && forex.value != null && forex.value <= 2,
    },
    { key: 'rupay', label: 'RuPay / UPI', test: (c: CreditCard) => !!c.networks?.includes(CardNetwork.RUPAY) },
    {
        key: 'feeWaivable',
        label: 'Fee waivable',
        test: (c: CreditCard) => !!c.feesAndCharges.annualFeeWaiver && c.feesAndCharges.annual.value !== 0,
    },
] as const;

export type QuickFilterKey = (typeof QUICK_FILTERS)[number]['key'];

/** Active quick filters combine with AND, like the sidebar's sections. */
export function matchesQuickFilters(card: CreditCard, active: readonly QuickFilterKey[]): boolean {
    return QUICK_FILTERS.every((f) => !active.includes(f.key) || f.test(card));
}
