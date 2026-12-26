import { describe, expect, it } from 'vitest';
import { Bank, BenefitType, CardType, type CreditCard } from '@/types/creditcard';
import { scoreCard } from '@/lib/cardScore';

const card = (over: Partial<CreditCard> = {}): CreditCard => ({
    name: 'Test Card',
    bankName: Bank.ICICI_BANK,
    cardType: CardType.REGULAR,
    benefits: [{ category: 'General', type: BenefitType.CASHBACK, value: 1 }],
    feesAndCharges: {
        annual: { value: 0, type: 'fixed' },
        joining: { value: 0, type: 'fixed' },
        cashWithdrawal: { value: null, type: 'fixed' },
        forex: { value: 3.5, type: 'percentage' },
    },
    link: 'https://example.com/card',
    ...over,
});

const part = (c: CreditCard, key: string) => scoreCard(c).parts.find((p) => p.key === key)!;

describe('scoreCard', () => {
    it('stays within 0–100 and adds up its parts', () => {
        const s = scoreCard(card());
        expect(s.total).toBeGreaterThanOrEqual(0);
        expect(s.total).toBeLessThanOrEqual(100);
        expect(s.parts.reduce((a, p) => a + p.max, 0)).toBe(100);
    });

    it('rewards a higher base rate', () => {
        const low = card();
        const high = card({ benefits: [{ category: 'General', type: BenefitType.CASHBACK, value: 2 }] });
        expect(scoreCard(high).total).toBeGreaterThan(scoreCard(low).total);
    });

    it('ignores partner discounts for the best-rate component', () => {
        const withDiscount = card({
            benefits: [
                { category: 'General', type: BenefitType.CASHBACK, value: 1 },
                { category: 'Entertainment', type: BenefitType.DISCOUNT, value: 25 },
            ],
        });
        expect(part(withDiscount, 'rewards').points).toBe(part(card(), 'rewards').points);
    });

    it('caps an uncapped headline rate at the net-value ceiling', () => {
        const ten = card({ benefits: [{ category: 'Dining', type: BenefitType.CASHBACK, value: 10 }] });
        const thirty = card({ benefits: [{ category: 'Dining', type: BenefitType.CASHBACK, value: 30 }] });
        expect(part(thirty, 'rewards').points).toBe(part(ten, 'rewards').points);
    });

    it('charges less for a fee that can be waived on spend', () => {
        const fee = { value: 5000, type: 'fixed' as const };
        const plain = card({ feesAndCharges: { ...card().feesAndCharges, annual: fee } });
        const waivable = card({
            feesAndCharges: { ...card().feesAndCharges, annual: fee, annualFeeWaiver: { minAnnualSpendInr: 300_000 } },
        });
        expect(part(waivable, 'fees').points).toBeGreaterThan(part(plain, 'fees').points);
        expect(part(card(), 'fees').points).toBe(30);
    });

    it('gives half marks for unpublished fees and says so', () => {
        const unknown = card({
            feesAndCharges: { ...card().feesAndCharges, annual: { value: null, type: 'fixed' }, forex: { value: null, type: 'percentage' } },
        });
        const s = scoreCard(unknown);
        expect(part(unknown, 'fees').points).toBe(15);
        expect(part(unknown, 'forex').points).toBe(5);
        expect(s.missing).toEqual(['annual fee', 'forex markup']);
    });

    it('scores lounge access', () => {
        const lounges = card({ lounge: { domestic: { quantity: 8, precondition: '' }, international: { quantity: 4, precondition: '' } } });
        expect(part(lounges, 'travel').points).toBe(15);
        expect(part(card(), 'travel').points).toBe(0);
    });
});
