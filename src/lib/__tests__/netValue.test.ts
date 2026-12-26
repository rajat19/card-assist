import { describe, expect, it } from 'vitest';
import { Bank, BenefitType, CardType, type CreditCard } from '@/types/creditcard';
import {
    UNCAPPED_RATE_CEILING_PCT,
    estimateNetValue,
    hasSpend,
    rankByNetValue,
    totalMonthlySpend,
} from '@/lib/netValue';

const baseFees = {
    annual: { value: 0, type: 'fixed' as const },
    joining: { value: 0, type: 'fixed' as const },
    cashWithdrawal: { value: null, type: 'fixed' as const },
    forex: { value: null, type: 'percentage' as const },
};

const card = (over: Partial<CreditCard> = {}): CreditCard => ({
    name: 'Test Card',
    bankName: Bank.HDFC_BANK,
    cardType: CardType.REGULAR,
    benefits: [],
    feesAndCharges: baseFees,
    link: 'https://example.com/card',
    ...over,
});

describe('spend profile helpers', () => {
    it('totals monthly spend and ignores junk values', () => {
        expect(totalMonthlySpend({ Dining: 1000, Fuel: 2000 })).toBe(3000);
        expect(totalMonthlySpend({ Dining: Number.NaN, Fuel: 500 })).toBe(500);
        expect(hasSpend({})).toBe(false);
        expect(hasSpend({ Dining: 0 })).toBe(false);
        expect(hasSpend({ Dining: 1 })).toBe(true);
    });
});

describe('estimateNetValue', () => {
    it('multiplies spend by the matching rate over a year', () => {
        const subject = card({
            benefits: [{ category: 'Dining', type: BenefitType.CASHBACK, value: 5 }],
        });
        const estimate = estimateNetValue(subject, { Dining: 10_000 });
        // 5% of ₹10,000 = ₹500/month = ₹6,000/year
        expect(estimate.annualRewardInr).toBe(6000);
        expect(estimate.netAnnualValueInr).toBe(6000);
    });

    it('subtracts the annual fee, and the joining fee in year one', () => {
        const subject = card({
            benefits: [{ category: 'General', type: BenefitType.CASHBACK, value: 1 }],
            feesAndCharges: {
                ...baseFees,
                annual: { value: 1000, type: 'fixed' },
                joining: { value: 500, type: 'fixed' },
            },
        });
        const estimate = estimateNetValue(subject, { General: 10_000 });
        expect(estimate.annualRewardInr).toBe(1200);
        expect(estimate.netAnnualValueInr).toBe(200);
        expect(estimate.firstYearValueInr).toBe(-300);
    });

    it('applies a spend-based fee waiver', () => {
        const subject = card({
            benefits: [{ category: 'General', type: BenefitType.CASHBACK, value: 1 }],
            feesAndCharges: {
                ...baseFees,
                annual: { value: 5000, type: 'fixed' },
                annualFeeWaiver: { minAnnualSpendInr: 300_000 },
            },
        });
        // ₹30,000/month = ₹3,60,000/year, over the ₹3,00,000 threshold.
        const waived = estimateNetValue(subject, { General: 30_000 });
        expect(waived.waiverApplied).toBe(true);
        expect(waived.effectiveAnnualFeeInr).toBe(0);

        const notWaived = estimateNetValue(subject, { General: 10_000 });
        expect(notWaived.waiverApplied).toBe(false);
        expect(notWaived.effectiveAnnualFeeInr).toBe(5000);
    });

    it('respects a published monthly cap', () => {
        const subject = card({
            benefits: [
                { category: 'Online Shopping', type: BenefitType.CASHBACK, value: 5, capPerMonthInr: 500 },
            ],
        });
        // 5% of ₹30,000 is ₹1,500, but the cap holds it to ₹500/month.
        const estimate = estimateNetValue(subject, { 'Online Shopping': 30_000 });
        expect(estimate.annualRewardInr).toBe(6000);
        expect(estimate.breakdown[0].capped).toBe(true);
    });

    it('applies a shared benefit\'s cap once across categories', () => {
        const subject = card({
            benefits: [
                { category: 'General', type: BenefitType.CASHBACK, value: 5, capPerMonthInr: 500 },
            ],
        });
        // Groceries and General both fall back to General: 5% of ₹20,000 each
        // would be ₹1,000 apiece, but the ₹500 cap covers them together.
        const estimate = estimateNetValue(subject, { Groceries: 20_000, General: 20_000 });
        expect(estimate.annualRewardInr).toBe(6000);
        expect(estimate.breakdown.every((b) => b.capped)).toBe(true);
    });

    it('matches merchant spend against a broader category', () => {
        const subject = card({
            benefits: [{ category: 'Online Shopping', type: BenefitType.CASHBACK, value: 5 }],
        });
        // Amazon spend generalises to Online Shopping.
        const estimate = estimateNetValue(subject, { Amazon: 10_000 });
        expect(estimate.breakdown[0].matchedCategory).toBe('Online Shopping');
        expect(estimate.annualRewardInr).toBe(6000);
    });

    it('falls back to the General rate for unmatched spend', () => {
        const subject = card({
            benefits: [
                { category: 'Fuel', type: BenefitType.CASHBACK, value: 5 },
                { category: 'General', type: BenefitType.CASHBACK, value: 1 },
            ],
        });
        const estimate = estimateNetValue(subject, { Groceries: 10_000 });
        expect(estimate.breakdown[0].matchedCategory).toBe('General');
        expect(estimate.annualRewardInr).toBe(1200);
    });

    it('prefers the most rewarding applicable benefit', () => {
        const subject = card({
            benefits: [
                { category: 'General', type: BenefitType.CASHBACK, value: 1 },
                { category: 'Dining', type: BenefitType.CASHBACK, value: 5 },
            ],
        });
        // Swiggy generalises to Dining (5%) before falling back to General (1%).
        expect(estimateNetValue(subject, { Swiggy: 10_000 }).breakdown[0].ratePct).toBe(5);
    });

    it('flags cards whose fees are unpublished', () => {
        const subject = card({
            benefits: [{ category: 'General', type: BenefitType.CASHBACK, value: 1 }],
            feesAndCharges: { ...baseFees, annual: { value: null, type: 'fixed' } },
        });
        expect(estimateNetValue(subject, { General: 1000 }).hasUnknownFees).toBe(true);
    });

    it('does not credit reward-point cards at their raw value', () => {
        const points = card({
            bankName: Bank.HDFC_BANK,
            benefits: [{ category: 'General', type: BenefitType.REWARD_POINTS, value: 4 }],
        });
        // 4 points per ₹100 at ₹0.20 (HDFC default) = 0.8%, so ₹10,000/month → ₹960/year.
        expect(estimateNetValue(points, { General: 10_000 }).annualRewardInr).toBeCloseTo(960, 6);
    });
});

describe('rankByNetValue', () => {
    it('puts a high-fee card below a free one when spend is low', () => {
        const premium = card({
            name: 'Premium',
            benefits: [{ category: 'General', type: BenefitType.CASHBACK, value: 2 }],
            feesAndCharges: { ...baseFees, annual: { value: 10_000, type: 'fixed' } },
        });
        const free = card({
            name: 'Free',
            benefits: [{ category: 'General', type: BenefitType.CASHBACK, value: 1 }],
        });

        const ranked = rankByNetValue([premium, free], { General: 10_000 });
        expect(ranked.map((r) => r.card.name)).toEqual(['Free', 'Premium']);
    });

    it('flips the ranking once spend justifies the fee', () => {
        const premium = card({
            name: 'Premium',
            benefits: [{ category: 'General', type: BenefitType.CASHBACK, value: 2 }],
            feesAndCharges: { ...baseFees, annual: { value: 10_000, type: 'fixed' } },
        });
        const free = card({
            name: 'Free',
            benefits: [{ category: 'General', type: BenefitType.CASHBACK, value: 1 }],
        });

        const ranked = rankByNetValue([premium, free], { General: 200_000 });
        expect(ranked.map((r) => r.card.name)).toEqual(['Premium', 'Free']);
    });
});

describe('estimate guard-rails', () => {
    it('excludes partner discounts from spend returns', () => {
        // Axis Magnus's "30% off dining" is a merchant offer, not a 30% return on
        // every rupee of dining — counting it made it the top card for a ₹6k
        // dining budget despite a ₹12,500 fee.
        const subject = card({
            benefits: [
                { category: 'Dining', type: BenefitType.DISCOUNT, value: 30 },
                { category: 'General', type: BenefitType.CASHBACK, value: 1 },
            ],
        });
        const estimate = estimateNetValue(subject, { Dining: 6000 });
        expect(estimate.breakdown[0].matchedCategory).toBe('General');
        expect(estimate.annualRewardInr).toBe(720);
    });

    it('caps an uncapped accelerated rate at the ceiling and flags it', () => {
        const subject = card({
            benefits: [{ category: 'Entertainment', type: BenefitType.CASHBACK, value: 25 }],
        });
        const estimate = estimateNetValue(subject, { Entertainment: 10_000 });
        expect(estimate.breakdown[0].ratePct).toBe(UNCAPPED_RATE_CEILING_PCT);
        expect(estimate.breakdown[0].rateLimited).toBe(true);
        expect(estimate.hasAssumedCaps).toBe(true);
        expect(estimate.annualRewardInr).toBe(12_000);
    });

    it('honours a published cap instead of the ceiling', () => {
        const subject = card({
            benefits: [
                { category: 'Entertainment', type: BenefitType.CASHBACK, value: 25, capPerMonthInr: 300 },
            ],
        });
        const estimate = estimateNetValue(subject, { Entertainment: 10_000 });
        expect(estimate.breakdown[0].ratePct).toBe(25);
        expect(estimate.breakdown[0].rateLimited).toBe(false);
        expect(estimate.annualRewardInr).toBe(3600);
    });

    it('leaves ordinary rates untouched', () => {
        const subject = card({
            benefits: [{ category: 'Dining', type: BenefitType.CASHBACK, value: 5 }],
        });
        const estimate = estimateNetValue(subject, { Dining: 10_000 });
        expect(estimate.breakdown[0].rateLimited).toBe(false);
        expect(estimate.hasAssumedCaps).toBe(false);
        expect(estimate.annualRewardInr).toBe(6000);
    });
});

describe('tiered rates', () => {
    it('assumes the base tier when a category quotes several rates', () => {
        // Axis Magnus: 12 points per ₹200 up to ₹1.5L/month, 35 above it. The
        // thresholds aren't in the data, so the base tier is the honest default.
        const subject = card({
            bankName: Bank.AXIS_BANK,
            name: 'Axis Bank Magnus Credit Card',
            benefits: [
                { category: 'General', type: BenefitType.REWARD_POINTS, value: 12, perInr: 200 },
                { category: 'General', type: BenefitType.REWARD_POINTS, value: 35, perInr: 200 },
            ],
        });
        const estimate = estimateNetValue(subject, { General: 10_000 });
        // 12 per ₹200 = 6 per ₹100, and EDGE points are worth ~₹0.20 → 1.2%.
        expect(estimate.breakdown[0].ratePct).toBeCloseTo(1.2, 10);
        expect(estimate.breakdown[0].tiered).toBe(true);
        expect(estimate.hasAssumedCaps).toBe(true);
    });

    it('still prefers a better category over the base rate', () => {
        const subject = card({
            benefits: [
                { category: 'General', type: BenefitType.CASHBACK, value: 1 },
                { category: 'Dining', type: BenefitType.CASHBACK, value: 5 },
                { category: 'Dining', type: BenefitType.CASHBACK, value: 3 },
            ],
        });
        const estimate = estimateNetValue(subject, { Dining: 10_000 });
        // Dining beats General, but within Dining the lower tier is assumed.
        expect(estimate.breakdown[0].matchedCategory).toBe('Dining');
        expect(estimate.breakdown[0].ratePct).toBe(3);
    });
});
