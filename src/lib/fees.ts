import type { CreditCard, FeeItem, FeesAndCharges } from '@/types/creditcard';

/** Shown wherever a fee is genuinely absent from the source page. */
export const UNKNOWN_FEE_LABEL = 'Not listed';

export function formatInr(value: number): string {
    return `₹${value.toLocaleString('en-IN')}`;
}

/** ₹3,50,000 → "₹3.5L", ₹25,00,000 → "₹25L", ₹5,000 → "₹5,000". For tight spaces. */
export function formatInrShort(value: number): string {
    if (value >= 100_000) return `₹${Math.round((value / 100_000) * 10) / 10}L`;
    return formatInr(value);
}

/**
 * Render a fee without ever claiming a charge is nil when we simply don't know.
 * `zeroLabel` lets callers say "Lifetime Free" for annual fees and "Free" for
 * joining fees while keeping the unknown case honest.
 */
export function formatFee(fee: FeeItem | undefined, zeroLabel = 'Nil'): string {
    if (!fee || fee.value == null) return UNKNOWN_FEE_LABEL;
    if (fee.value === 0) return zeroLabel;
    return fee.type === 'percentage' ? `${fee.value}%` : formatInr(fee.value);
}

export function isKnownFee(fee: FeeItem | undefined): boolean {
    return !!fee && fee.value != null;
}

/** Fee amount for sorting/maths; unknown fees sort as 0 but are flagged in UI. */
export function feeAmount(fee: FeeItem | undefined): number {
    return fee?.value ?? 0;
}

/** Slider granularity for fee range filters. */
export const FEE_STEP = 500;

/**
 * Filter ceilings derived from the catalogue, so the sliders cover the real
 * range instead of a hardcoded ₹1,00,000 that squashes every card into the
 * bottom few pixels.
 */
export function feeCeilings(cards: CreditCard[]): { joining: number; annual: number } {
    const ceiling = (values: number[]) => {
        const max = values.length ? Math.max(...values) : 0;
        return Math.max(FEE_STEP, Math.ceil(max / FEE_STEP) * FEE_STEP);
    };
    return {
        joining: ceiling(cards.map((c) => feeAmount(c.feesAndCharges.joining))),
        annual: ceiling(cards.map((c) => feeAmount(c.feesAndCharges.annual))),
    };
}

export function annualFeeWaiverText(fees: FeesAndCharges): string | null {
    const waiver = fees.annualFeeWaiver;
    if (!waiver) return null;
    if (waiver.minAnnualSpendInr != null) {
        return `Waived on ${formatInr(waiver.minAnnualSpendInr)} annual spend`;
    }
    return waiver.description ?? null;
}
