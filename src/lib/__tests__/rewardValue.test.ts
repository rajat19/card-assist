import { describe, expect, it } from 'vitest';
import { Bank, BenefitType, CardType, type Benefit, type CreditCard } from '@/types/creditcard';
import {
    DEFAULT_POINT_VALUE_INR,
    baseRate,
    effectiveRatePct,
    headlineRate,
    isEstimatedRate,
    pointValueInr,
    ratedBenefits,
} from '@/lib/rewardValue';

const benefit = (over: Partial<Benefit> = {}): Benefit => ({
    category: 'General',
    type: BenefitType.CASHBACK,
    value: 1,
    ...over,
});

const card = (over: Partial<CreditCard> = {}): CreditCard => ({
    name: 'Test Card',
    bankName: Bank.ICICI_BANK,
    cardType: CardType.REGULAR,
    benefits: [],
    feesAndCharges: {
        annual: { value: 0, type: 'fixed' },
        joining: { value: 0, type: 'fixed' },
        cashWithdrawal: { value: null, type: 'fixed' },
        forex: { value: null, type: 'percentage' },
    },
    link: 'https://example.com/card',
    ...over,
});

describe('effectiveRatePct', () => {
    it('passes cashback through as a percentage', () => {
        expect(effectiveRatePct(benefit({ type: BenefitType.CASHBACK, value: 5 }), card())).toBe(5);
    });

    it('converts points per ₹100 using the reward-point value', () => {
        // 20 points per ₹100 at ₹0.25/point is a 5% return, not 20%.
        const rate = effectiveRatePct(
            benefit({ type: BenefitType.REWARD_POINTS, value: 20 }),
            card({ bankName: Bank.ICICI_BANK }),
        );
        expect(rate).toBe(20 * DEFAULT_POINT_VALUE_INR);
        expect(rate).toBe(5);
    });

    it('uses the card-specific point value when the reward currency differs', () => {
        // IndiGo BluChips are worth ~₹0.65 against fares, unlike base Axis points.
        const indigo = card({ name: 'IndiGo Axis Bank Premium Credit Card', bankName: Bank.AXIS_BANK });
        expect(pointValueInr(indigo)).toBe(0.65);
        expect(pointValueInr(card({ name: 'Other Axis Card', bankName: Bank.AXIS_BANK }))).toBe(0.2);
        expect(effectiveRatePct(benefit({ type: BenefitType.REWARD_POINTS, value: 7 }), indigo)).toBeCloseTo(4.55, 10);
    });

    it('uses the card override for miles, else the generic mile value', () => {
        // Atlas EDGE Miles are worth ₹1 on Travel EDGE; a generic airline mile is ₹0.60.
        const miles = benefit({ type: BenefitType.MILES, value: 2 });
        const atlas = card({ name: 'Axis Bank Atlas Credit Card', bankName: Bank.AXIS_BANK });
        expect(effectiveRatePct(miles, atlas)).toBe(2);
        expect(effectiveRatePct(miles, card({ name: 'Other Axis Card', bankName: Bank.AXIS_BANK }))).toBeCloseTo(1.2, 10);
    });

    it('respects a non-standard accrual basis', () => {
        // "12 EDGE points per ₹200" is 6 per ₹100 — half what the raw number implies.
        const axis = card({ name: 'Other Axis Card', bankName: Bank.AXIS_BANK });
        const per200 = benefit({ type: BenefitType.REWARD_POINTS, value: 12, perInr: 200 });
        const per100 = benefit({ type: BenefitType.REWARD_POINTS, value: 12 });
        expect(effectiveRatePct(per200, axis)).toBeCloseTo(1.2, 10);
        expect(effectiveRatePct(per100, axis)).toBeCloseTo(2.4, 10);
    });

    it('returns null for benefits that are not a rate', () => {
        expect(effectiveRatePct(benefit({ type: BenefitType.VOUCHER, value: 5000 }), card())).toBeNull();
        expect(effectiveRatePct(benefit({ type: BenefitType.FIXED, value: 1000 }), card())).toBeNull();
    });

    it('returns null for a zero or negative rate', () => {
        expect(effectiveRatePct(benefit({ value: 0 }), card())).toBeNull();
        expect(effectiveRatePct(benefit({ value: -1 }), card())).toBeNull();
    });

    it('marks accrual-based rates as estimates', () => {
        expect(isEstimatedRate(benefit({ type: BenefitType.REWARD_POINTS }))).toBe(true);
        expect(isEstimatedRate(benefit({ type: BenefitType.MILES }))).toBe(true);
        expect(isEstimatedRate(benefit({ type: BenefitType.CASHBACK }))).toBe(false);
    });
});

describe('ranking helpers', () => {
    const subject = card({
        bankName: Bank.ICICI_BANK,
        benefits: [
            benefit({ category: 'General', type: BenefitType.REWARD_POINTS, value: 4 }), // 1%
            benefit({ category: 'Fuel', type: BenefitType.REWARD_POINTS, value: 20 }), // 5%
            benefit({ category: 'Dining', type: BenefitType.CASHBACK, value: 3 }), // 3%
            benefit({ category: 'Travel', type: BenefitType.VOUCHER, value: 5000 }), // no rate
        ],
    });

    it('sorts by comparable rate rather than raw value', () => {
        expect(ratedBenefits(subject).map((r) => r.benefit.category)).toEqual([
            'Fuel',
            'Dining',
            'General',
        ]);
    });

    it('picks the best non-base category as the headline', () => {
        expect(headlineRate(subject)?.benefit.category).toBe('Fuel');
        expect(headlineRate(subject)?.ratePct).toBe(5);
    });

    it('reports the base rate separately', () => {
        expect(baseRate(subject)?.ratePct).toBe(1);
    });

    it('takes the lowest General tier as the base rate, not the high-spend tier', () => {
        const tiered = card({
            benefits: [
                benefit({ type: BenefitType.REWARD_POINTS, value: 35, perInr: 200 }), // above ₹1.5L/month
                benefit({ type: BenefitType.REWARD_POINTS, value: 12, perInr: 200 }),
            ],
        });
        expect(baseRate(tiered)?.benefit.value).toBe(12);
    });

    it('falls back to the base rate when there is nothing else', () => {
        const baseOnly = card({ benefits: [benefit({ category: 'General', value: 1.5 })] });
        expect(headlineRate(baseOnly)?.benefit.category).toBe('General');
    });

    it('handles a card with no rate-bearing benefits', () => {
        const voucherOnly = card({ benefits: [benefit({ type: BenefitType.VOUCHER, value: 1000 })] });
        expect(ratedBenefits(voucherOnly)).toEqual([]);
        expect(headlineRate(voucherOnly)).toBeNull();
    });
});

describe('point-value overrides survive naming differences between sources', () => {
    it('matches on product words, not the exact name', () => {
        // Override is keyed 'Infinia Credit Card'; open data calls it something else.
        expect(pointValueInr(card({ name: 'HDFC Bank Infinia Credit Card (Metal Edition)', bankName: Bank.HDFC_BANK }))).toBe(1);
        expect(pointValueInr(card({ name: 'HDFC Bank Infinia Metal Credit Card', bankName: Bank.HDFC_BANK }))).toBe(1);
    });

    it('does not apply an issuer-named override to another bank', () => {
        // 'Times Black ICICI Bank Credit Card' must not leak onto a same-named product elsewhere.
        expect(pointValueInr(card({ name: 'Times Black Credit Card', bankName: Bank.HDFC_BANK }))).toBe(0.2);
    });

    it('needs every product word, so a near-miss falls back to the bank value', () => {
        // 'Indianoil Premium' (EDGE Miles) must not catch the plain IndianOil Axis card.
        expect(pointValueInr(card({ name: 'IndianOil Axis Bank Credit Card', bankName: Bank.AXIS_BANK }))).toBe(0.2);
    });
});
