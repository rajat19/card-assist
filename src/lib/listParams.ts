/**
 * List-view state ⇄ query string, so a filtered view can be shared and the
 * back button steps through it:
 *
 *   ?q=travel&sort=annualFeeAsc&quick=lounge,lowForex
 *    &bank=HDFC Bank,Axis Bank&type=premium&cat=Dining&joining=0-500&annual=0-5000
 *
 * Defaults are left out of the URL, and values that don't parse are dropped,
 * so a stale or hand-edited link degrades to the default view.
 */

import { Bank, CardType } from '@/types/creditcard';
import type { CardFilters } from '@/components/CardFilters';
import { QUICK_FILTERS, defaultFilters, type QuickFilterKey } from '@/lib/quickFilters';

export const SORT_KEYS = ['score', 'netValue', 'rate', 'annualFeeAsc', 'name', 'relevance'] as const;
export type ListSortKey = (typeof SORT_KEYS)[number];

export interface ListState {
    q: string;
    /** `undefined` = not chosen; the page picks its own default. */
    sort?: ListSortKey;
    quick: QuickFilterKey[];
    filters: CardFilters;
}

type Ceilings = { joining: number; annual: number };

const BANKS = new Set<string>(Object.values(Bank));
const CARD_TYPES = new Set<string>(Object.values(CardType));
const QUICK_KEYS = new Set<string>(QUICK_FILTERS.map((f) => f.key));

const list = (params: URLSearchParams, key: string) =>
    (params.get(key) ?? '').split(',').map((s) => s.trim()).filter(Boolean);

function range(raw: string | null, ceiling: number): [number, number] {
    const m = raw?.match(/^(\d+)-(\d+)$/);
    if (!m) return [0, ceiling];
    const lo = Math.min(Number(m[1]), ceiling);
    const hi = Math.min(Number(m[2]), ceiling);
    return lo <= hi ? [lo, hi] : [0, ceiling];
}

export function parseListParams(params: URLSearchParams, ceilings: Ceilings): ListState {
    const sort = params.get('sort');
    return {
        q: params.get('q')?.trim() ?? '',
        sort: (SORT_KEYS as readonly string[]).includes(sort ?? '') ? (sort as ListSortKey) : undefined,
        quick: list(params, 'quick').filter((k) => QUICK_KEYS.has(k)) as QuickFilterKey[],
        filters: {
            banks: list(params, 'bank').filter((b) => BANKS.has(b)) as Bank[],
            cardTypes: list(params, 'type').filter((t) => CARD_TYPES.has(t)) as CardType[],
            benefitCategories: list(params, 'cat'),
            joiningFeeRange: range(params.get('joining'), ceilings.joining),
            annualFeeRange: range(params.get('annual'), ceilings.annual),
        },
    };
}

export function writeListParams(state: ListState, ceilings: Ceilings): URLSearchParams {
    const params = new URLSearchParams();
    const defaults = defaultFilters(ceilings);
    const setList = (key: string, values: readonly string[]) => values.length && params.set(key, values.join(','));
    const setRange = (key: string, value: [number, number], def: [number, number]) =>
        (value[0] !== def[0] || value[1] !== def[1]) && params.set(key, `${value[0]}-${value[1]}`);

    if (state.q) params.set('q', state.q);
    if (state.sort) params.set('sort', state.sort);
    setList('quick', state.quick);
    setList('bank', state.filters.banks);
    setList('type', state.filters.cardTypes);
    setList('cat', state.filters.benefitCategories);
    setRange('joining', state.filters.joiningFeeRange, defaults.joiningFeeRange);
    setRange('annual', state.filters.annualFeeRange, defaults.annualFeeRange);
    return params;
}
