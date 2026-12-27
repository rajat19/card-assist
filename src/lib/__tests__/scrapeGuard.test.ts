import { describe, expect, it } from 'vitest';
import { compareCards, filledFields } from '../scrapeGuard';

const card = (name: string) => ({
    name,
    link: 'https://bank.example/card',
    benefits: [{ type: 'cashback', value: 1 }, { type: 'cashback', value: 5 }],
    feesAndCharges: { joining: 500, annual: 500 },
});
const deck = () => Array.from({ length: 40 }, (_, i) => card(`Card ${i}`));

describe('scrape guard', () => {
    it('counts only filled leaves', () => {
        expect(filledFields({ a: null, b: '', c: 0, d: [1, { e: false }] })).toBe(3);
    });

    it('passes an unchanged or lightly edited scrape', () => {
        const after = deck();
        after[2].feesAndCharges.annual = 999;
        expect(compareCards([{ before: deck(), after }]).suspicious).toBe(false);
    });

    it('passes new cards', () => {
        expect(compareCards([{ before: deck(), after: [...deck(), card('New')] }]).suspicious).toBe(false);
    });

    it('flags a removed card', () => {
        const r = compareCards([{ before: deck(), after: deck().slice(1) }]);
        expect(r.removed).toEqual(['Card 0']);
        expect(r.suspicious).toBe(true);
    });

    it('flags many cards losing their data', () => {
        const after = deck().map((c, i) => (i < 6 ? { name: c.name, link: c.link } : c));
        const r = compareCards([{ before: deck(), after }]);
        expect(r.shrunk).toHaveLength(6);
        expect(r.suspicious).toBe(true);
    });

    it('flags a broad drop even when no single card shrinks much', () => {
        // Every card loses one fee: 8 → 7 fields each, a 12.5% drop overall.
        const after = deck().map((c) => ({ ...c, feesAndCharges: { joining: c.feesAndCharges.joining, annual: null } }));
        const r = compareCards([{ before: deck(), after }]);
        expect(r.shrunk).toHaveLength(0);
        expect(r.suspicious).toBe(true);
    });
});
