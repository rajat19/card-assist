import {
    Plane, ShoppingCart, Utensils, Fuel, ShoppingBag,
    Zap, GraduationCap, Shield, Globe, Gift,
    Popcorn, Package, Star, Car, Smartphone, Home,
    HeartPulse, Flag, Wallet,
} from 'lucide-react';
import { BenefitType, type Benefit, type CreditCard } from '@/types/creditcard';
import { accrualBasisInr, effectiveRatePct, formatRatePct, isEstimatedRate } from '@/lib/rewardValue';

const ICON_CLASS = 'h-3 w-3 shrink-0';
const ICON_CLASS_LG = 'h-4 w-4 shrink-0';

export const getCategoryIcon = (category: string, size: 'sm' | 'lg' = 'sm') => {
    const cls = size === 'lg' ? ICON_CLASS_LG : ICON_CLASS;
    const cat = category.toLowerCase();
    if (cat.includes('travel') || cat.includes('international') || cat.includes('flight') || cat.includes('hotel')) return <Plane className={`${cls} text-blue-500`} />;
    if (cat.includes('amazon') || cat.includes('flipkart') || cat.includes('myntra') || cat.includes('online shopping')) return <ShoppingCart className={`${cls} text-orange-500`} />;
    if (cat.includes('shopping')) return <ShoppingBag className={`${cls} text-pink-500`} />;
    if (cat.includes('dining') || cat.includes('swiggy') || cat.includes('zomato')) return <Utensils className={`${cls} text-red-500`} />;
    if (cat.includes('fuel')) return <Fuel className={`${cls} text-amber-600`} />;
    if (cat.includes('entertainment') || cat.includes('bookmyshow')) return <Popcorn className={`${cls} text-purple-500`} />;
    if (cat.includes('grocer') || cat.includes('bigbasket')) return <Package className={`${cls} text-green-600`} />;
    if (cat.includes('telecom')) return <Smartphone className={`${cls} text-sky-500`} />;
    if (cat.includes('utilit')) return <Zap className={`${cls} text-yellow-500`} />;
    if (cat.includes('rent')) return <Home className={`${cls} text-stone-500`} />;
    if (cat.includes('wallet')) return <Wallet className={`${cls} text-cyan-600`} />;
    if (cat.includes('education')) return <GraduationCap className={`${cls} text-indigo-500`} />;
    if (cat.includes('insurance')) return <Shield className={`${cls} text-teal-500`} />;
    if (cat.includes('health')) return <HeartPulse className={`${cls} text-rose-600`} />;
    if (cat.includes('golf')) return <Flag className={`${cls} text-lime-600`} />;
    if (cat.includes('uber') || cat.includes('ola')) return <Car className={`${cls} text-gray-600`} />;
    if (cat.includes('lifestyle')) return <Gift className={`${cls} text-rose-500`} />;
    if (cat.includes('adani')) return <Globe className={`${cls} text-emerald-500`} />;
    return <Star className={`${cls} text-financial-blue`} />;
};

export const getBenefitTypeLabel = (type: BenefitType) => {
    switch (type) {
        case BenefitType.CASHBACK: return 'Cashback';
        case BenefitType.REWARD_POINTS: return 'Reward Points';
        case BenefitType.MILES: return 'Miles';
        case BenefitType.DISCOUNT: return 'Discount';
        case BenefitType.WAIVER: return 'Waiver';
        case BenefitType.REBATE: return 'Rebate';
        case BenefitType.REIMBURSEMENT: return 'Reimbursement';
        case BenefitType.VOUCHER: return 'Voucher';
        case BenefitType.FIXED: return 'Fixed';
        default: return '';
    }
};

/**
 * The benefit's rate in its own unit. `value` is a percentage for cashback-like
 * types but an accrual per ₹100 for points/miles, so "5%" and "20 RP / ₹100"
 * must not be rendered with the same suffix.
 */
export const formatBenefitValue = (benefit: Benefit): string => {
    const basis = accrualBasisInr(benefit).toLocaleString('en-IN');
    switch (benefit.type) {
        case BenefitType.REWARD_POINTS:
            return `${benefit.value} RP / ₹${basis}`;
        case BenefitType.MILES:
            return `${benefit.value} mi / ₹${basis}`;
        case BenefitType.VOUCHER:
        case BenefitType.FIXED:
            return `₹${benefit.value.toLocaleString('en-IN')}`;
        default:
            return `${benefit.value}%`;
    }
};

/**
 * Comparable return, shown alongside accrual rates. Estimated because it depends
 * on a reward-point valuation (see lib/rewardValue). Returns null for cashback,
 * where the effective rate is just the stated percentage.
 */
export const formatEffectiveRate = (
    benefit: Benefit,
    card: Pick<CreditCard, 'name' | 'bankName'>,
): string | null => {
    if (!isEstimatedRate(benefit)) return null;
    const rate = effectiveRatePct(benefit, card);
    return rate == null ? null : `≈${formatRatePct(rate)} back`;
};
