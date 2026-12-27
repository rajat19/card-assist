import { describe, expect, it } from 'vitest';
import {
    brandsInScope,
    caBenefits,
    linkGroups,
    looseKey,
    mergeInto,
    normName,
    within,
    type Conflict,
    type OpenCard,
} from '../../../scripts/import-open-data';

const open = (over: Partial<OpenCard>): OpenCard => ({
    dataset: 'CardAdvisor', id: 'x', slug: 'axis', name: 'X', networks: [], cardType: 'regular',
    availability: 'open', annual: null, joining: null, forex: null, waiverSpend: null, cashAdvance: null,
    benefits: [], skippedRows: 0, lounge: {}, link: null, asOf: '2026-12-01',
    source: { name: 'CardAdvisor', url: 'https://cardadvisor.in/cards/x', license: 'CC BY 4.0', snapshot: '2026-12-26' },
    ...over,
});

const ours = (annual: number | null, extra: Record<string, unknown> = {}) => ({
    name: 'Axis Test Credit Card', bankName: 'Axis Bank', cardType: 'regular', benefits: [{ category: 'General', type: 'cashback' as const, value: 1 }],
    feesAndCharges: {
        annual: { value: annual, type: 'fixed' }, joining: { value: null, type: 'fixed' },
        cashWithdrawal: { value: null, type: 'percentage' }, forex: { value: null, type: 'percentage' },
    },
    link: 'https://www.axis.bank.in/x', dataSource: 'scraped', updatedAt: '2026-03-01', status: 'published', ...extra,
});

describe('name matching', () => {
    it('ignores bank, network and spacing words but keeps "+" variants distinct', () => {
        expect(normName('Axis Bank MY Zone Credit Card')).toBe(normName('My Zone'));
        expect(normName('Money Back Credit Card')).toBe(normName('MoneyBack'));
        expect(normName('MoneyBack+ Credit Card')).not.toBe(normName('MoneyBack Credit Card'));
    });
    it('applies the fee and forex tolerances', () => {
        expect(within(499, 500, 1)).toBe(true);
        expect(within(499, 502, 1)).toBe(false);
        expect(within(3.5, 3.54, 0.05)).toBe(true);
    });
});

describe('CardAdvisor reward rows', () => {
    it('turns effective % back into points per ₹100 and keeps caps only for cashback', () => {
        const { benefits } = caBenefits({
            rewards: [
                { category: 'DEFAULT', rewardType: 'AIRLINE_MILES', ratePct: 4, monthlyCapRs: 20000, pointValuePaisa: 200, merchants: null },
                { category: 'DINING', rewardType: 'CASHBACK', ratePct: 4, monthlyCapRs: 500, pointValuePaisa: 100, merchants: 'Swiggy, Zomato' },
            ],
        });
        expect(benefits.find((b) => b.category === 'General')).toMatchObject({ type: 'miles', value: 2 });
        expect(benefits.find((b) => b.category === 'General')?.capPerMonthInr).toBeUndefined();
        expect(benefits.filter((b) => ['Swiggy', 'Zomato'].includes(b.category))).toHaveLength(2);
        expect(benefits.find((b) => b.category === 'Swiggy')?.capPerMonthInr).toBe(500);
    });
    it('skips rates limited to merchants we cannot name, and rows with no canonical category', () => {
        const { benefits, skipped } = caBenefits({
            rewards: [
                { category: 'TRAVEL', rewardType: 'REWARD_POINTS', ratePct: 5, monthlyCapRs: null, pointValuePaisa: 100, merchants: 'HDFC SmartBuy flights' },
                { category: 'TOLLS', rewardType: 'CASHBACK', ratePct: 1, monthlyCapRs: null, pointValuePaisa: 100, merchants: null },
            ],
        });
        expect(benefits).toEqual([]);
        expect(skipped).toBe(2);
    });
    it('does not turn sub-20-paise points into inflated points-per-₹100', () => {
        const { benefits } = caBenefits({ rewards: [{ category: 'DEFAULT', rewardType: 'REWARD_POINTS', ratePct: 1, monthlyCapRs: null, pointValuePaisa: 1, merchants: null }] });
        expect(benefits[0]).toMatchObject({ type: 'cashback', value: 1 });
    });
    it('recognises brand-only scopes', () => {
        expect(brandsInScope('Swiggy, Zomato, Ola')).toEqual(['Swiggy', 'Zomato', 'Ola']);
        expect(brandsInScope('HDFC SmartBuy brand vouchers')).toEqual([]);
    });
});

describe('merge keeps bank data primary', () => {
    it('fills a null fee, records provenance, and refreshes only while untouched', () => {
        const card = ours(null);
        const conflicts: Conflict[] = [];
        mergeInto(card as never, [open({ annual: 500 })], 'axis', conflicts);
        expect(card.feesAndCharges.annual.value).toBe(500);
        expect((card as never as { openData: { filled: Record<string, number> } }).openData.filled.annual).toBe(500);

        mergeInto(card as never, [open({ annual: 600 })], 'axis', conflicts); // still ours-from-open: refresh
        expect(card.feesAndCharges.annual.value).toBe(600);

        card.feesAndCharges.annual.value = 750; // a bank scrape changed it
        mergeInto(card as never, [open({ annual: 900 })], 'axis', conflicts);
        expect(card.feesAndCharges.annual.value).toBe(750);
        expect(conflicts).toHaveLength(1);
    });
    it('never overwrites a bank value and flags ours-0 vs theirs>0', () => {
        const card = ours(0);
        const conflicts: Conflict[] = [];
        mergeInto(card as never, [open({ annual: 5000 })], 'axis', conflicts);
        expect(card.feesAndCharges.annual.value).toBe(0);
        expect(conflicts[0].flag).toMatch(/null→0/);
    });
    it('treats ₹499 vs ₹500 as agreement', () => {
        const conflicts: Conflict[] = [];
        mergeInto(ours(499) as never, [open({ annual: 500 })], 'axis', conflicts);
        expect(conflicts).toHaveLength(0);
    });
    it('promotes a pending stub that gets benefits', () => {
        const stub = ours(null, { benefits: [], status: 'pending' });
        mergeInto(stub as never, [open({ benefits: [{ category: 'General', type: 'cashback', value: 1.5 }], cardType: 'entry' })], 'axis', []);
        expect(stub.status).toBe('published');
        expect(stub.dataSource).toBe('open-data');
        expect(stub.cardType).toBe('entry');
    });
});

describe('same card named differently by the two datasets', () => {
    const tm = open({ dataset: 'india-credit-card-benefits', name: 'HDFC Bank Infinia Credit Card (Metal Edition)', annual: 12500, networks: ['Visa'] });
    const ca = open({ dataset: 'CardAdvisor', name: 'HDFC Bank Infinia Metal Credit Card', annual: 12500, networks: ['Visa'] });
    const groupsOf = (...cards: OpenCard[]) => new Map(cards.map((c, i) => [`k${i}`, [c]]));

    it('ignores only metal/edition wording', () => {
        expect(looseKey('Infinia Metal')).toBe(looseKey('Infinia Credit Card (Metal Edition)'));
        expect(looseKey('Diners Club Black')).not.toBe(looseKey('Diners Club Privilege'));
    });
    it('merges one record per dataset, tm first, when fees and network agree', () => {
        const r = linkGroups('hdfc', groupsOf(ca, tm));
        expect(r.groups.size).toBe(1);
        expect([...r.groups.values()][0].map((o) => o.dataset)).toEqual(['india-credit-card-benefits', 'CardAdvisor']);
        expect(r.merged).toHaveLength(1);
    });
    it('does not merge when a fee differs, a network differs, or one dataset lists two', () => {
        expect(linkGroups('hdfc', groupsOf(tm, { ...ca, annual: 10000 })).groups.size).toBe(2);
        expect(linkGroups('hdfc', groupsOf(tm, { ...ca, networks: ['Mastercard'] })).groups.size).toBe(2);
        const plain = open({ dataset: 'CardAdvisor', name: 'HDFC Bank Infinia Credit Card', annual: 12500, networks: ['Visa'] });
        const r = linkGroups('hdfc', groupsOf(tm, ca, plain));
        expect(r.groups.size).toBe(3);
        expect(r.unsure.length).toBeGreaterThan(0);
    });
});
