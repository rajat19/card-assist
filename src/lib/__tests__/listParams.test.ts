import { describe, expect, it } from 'vitest';
import { Bank, CardType } from '@/types/creditcard';
import { parseListParams, writeListParams, type ListState } from '@/lib/listParams';
import { defaultFilters } from '@/lib/quickFilters';

const ceilings = { joining: 10_000, annual: 50_000 };

describe('list view query string', () => {
    it('round-trips a filtered view', () => {
        const state: ListState = {
            q: 'travel',
            sort: 'annualFeeAsc',
            quick: ['lounge', 'lowForex'],
            filters: {
                banks: [Bank.HDFC_BANK, Bank.AXIS_BANK],
                cardTypes: [CardType.PREMIUM],
                benefitCategories: ['Dining'],
                joiningFeeRange: [0, 500],
                annualFeeRange: [1000, 5000],
            },
        };
        const params = writeListParams(state, ceilings);
        expect(parseListParams(new URLSearchParams(params.toString()), ceilings)).toEqual(state);
    });

    it('leaves defaults out of the URL', () => {
        const params = writeListParams({ q: '', quick: [], filters: defaultFilters(ceilings) }, ceilings);
        expect(params.toString()).toBe('');
    });

    it('drops values that do not parse', () => {
        const state = parseListParams(
            new URLSearchParams('sort=bogus&quick=lounge,nope&bank=Fake Bank&type=gold&joining=900-100&annual=abc'),
            ceilings,
        );
        expect(state).toEqual({ q: '', sort: undefined, quick: ['lounge'], filters: defaultFilters(ceilings) });
    });

    it('clamps fee ranges to the catalogue ceiling', () => {
        const state = parseListParams(new URLSearchParams('annual=0-999999'), ceilings);
        expect(state.filters.annualFeeRange).toEqual([0, 50_000]);
    });
});
