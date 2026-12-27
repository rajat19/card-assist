import { describe, expect, it } from 'vitest';
import { UNKNOWN_FEE_LABEL, annualFeeWaiverText, feeAmount, formatFee, isKnownFee } from '@/lib/fees';

describe('formatFee', () => {
    it('never presents an unlisted fee as free — the original data bug', () => {
        expect(formatFee({ value: null, type: 'fixed' }, 'Lifetime Free')).toBe(UNKNOWN_FEE_LABEL);
        expect(formatFee(undefined, 'Free')).toBe(UNKNOWN_FEE_LABEL);
    });

    it('uses the caller\'s wording for a genuine zero', () => {
        expect(formatFee({ value: 0, type: 'fixed' }, 'Lifetime Free')).toBe('Lifetime Free');
        expect(formatFee({ value: 0, type: 'percentage' }, 'Zero markup')).toBe('Zero markup');
    });

    it('formats amounts and percentages', () => {
        expect(formatFee({ value: 12_500, type: 'fixed' })).toBe('₹12,500');
        expect(formatFee({ value: 3.5, type: 'percentage' })).toBe('3.5%');
    });
});

describe('isKnownFee / feeAmount', () => {
    it('separates unknown from zero', () => {
        expect(isKnownFee({ value: 0, type: 'fixed' })).toBe(true);
        expect(isKnownFee({ value: null, type: 'fixed' })).toBe(false);
        expect(feeAmount({ value: null, type: 'fixed' })).toBe(0);
        expect(feeAmount({ value: 750, type: 'fixed' })).toBe(750);
    });
});

describe('annualFeeWaiverText', () => {
    const fees = {
        annual: { value: 2000, type: 'fixed' as const },
        joining: { value: 0, type: 'fixed' as const },
        cashWithdrawal: { value: null, type: 'fixed' as const },
        forex: { value: null, type: 'percentage' as const },
    };

    it('states the spend threshold when known', () => {
        expect(annualFeeWaiverText({ ...fees, annualFeeWaiver: { minAnnualSpendInr: 300_000 } })).toBe(
            'Waived on ₹3,00,000 annual spend',
        );
    });

    it('falls back to the source wording, and is null with no waiver', () => {
        expect(
            annualFeeWaiverText({
                ...fees,
                annualFeeWaiver: { minAnnualSpendInr: null, description: 'Waived at the bank\'s discretion' },
            }),
        ).toBe('Waived at the bank\'s discretion');
        expect(annualFeeWaiverText(fees)).toBeNull();
    });
});
