import { describe, expect, it } from 'vitest';
import { parseCards, nonCanonicalCategories } from '@/lib/cardSchema';
import { CREDIT_CARDS } from '@/data/creditCards';
import { IMPLAUSIBLE_RATE_PCT, effectiveRatePct, isEstimatedRate } from '@/lib/rewardValue';

import auCards from '@/data/cards/au.json';
import axisCards from '@/data/cards/axis.json';
import bobCards from '@/data/cards/bank-of-baroda.json';
import federalCards from '@/data/cards/federal.json';
import hdfcCards from '@/data/cards/hdfc.json';
import hsbcCards from '@/data/cards/hsbc.json';
import iciciCards from '@/data/cards/icici.json';
import idfcCards from '@/data/cards/idfc-first.json';
import indusindCards from '@/data/cards/indusind.json';
import kotakCards from '@/data/cards/kotak.json';
import rblCards from '@/data/cards/rbl.json';
import sbiCards from '@/data/cards/sbi.json';
import yesCards from '@/data/cards/yes.json';

const RAW = [
    ...auCards, ...axisCards, ...bobCards, ...federalCards, ...hdfcCards, ...hsbcCards,
    ...iciciCards, ...idfcCards, ...indusindCards, ...kotakCards, ...rblCards, ...sbiCards,
    ...yesCards,
] as unknown[];

/**
 * These guard the shipped data, not just the code. `npm run validate:cards`
 * reports the same problems with more detail; this keeps them failing in CI even
 * if the script is skipped.
 */
describe('card data files', () => {
    it('every record satisfies the schema', () => {
        const { failures } = parseCards(RAW);
        expect(
            failures.map((f) => `${f.name}: ${f.issues.join('; ')}`),
        ).toEqual([]);
    });

    it('uses only canonical categories', () => {
        expect(nonCanonicalCategories(RAW)).toEqual([]);
    });

    it('has unique card names — names are the app\'s identity key', () => {
        const names = RAW.map((c) => (c as { name: string }).name.trim().toLowerCase());
        const duplicates = names.filter((name, i) => names.indexOf(name) !== i);
        expect([...new Set(duplicates)]).toEqual([]);
    });

    it('excludes pending stubs from the app catalogue', () => {
        const pendingNames = new Set(
            RAW.filter((c) => (c as { status?: string }).status === 'pending').map(
                (c) => (c as { name: string }).name,
            ),
        );
        for (const card of CREDIT_CARDS) {
            expect(pendingNames.has(card.name)).toBe(false);
            expect(card.benefits.length).toBeGreaterThan(0);
        }
    });

    it('has no reward-point rate that looks like a unit mix-up', () => {
        const suspicious = CREDIT_CARDS.flatMap((card) =>
            card.benefits
                .filter((b) => isEstimatedRate(b))
                .map((b) => ({ card: card.name, category: b.category, rate: effectiveRatePct(b, card) }))
                .filter((r) => (r.rate ?? 0) > IMPLAUSIBLE_RATE_PCT),
        );
        expect(suspicious).toEqual([]);
    });

    it('never encodes an unknown fee as a zero charge', () => {
        // A 0 must be a positive claim; anything unstated is null. The scrapers
        // used to default to 0, which rendered as "Lifetime Free".
        const hedged = CREDIT_CARDS.filter((card) => {
            const fee = card.feesAndCharges.annual;
            return fee.value === 0 && /not specified|assumed|confirm|unknown/i.test(fee.description ?? '');
        });
        expect(hedged.map((c) => c.name)).toEqual([]);
    });
});
