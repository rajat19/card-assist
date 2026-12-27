import { Benefit, CreditCard } from '@/types/creditcard';
import { getCategoryIcon, formatBenefitValue, formatEffectiveRate } from '@/lib/benefitUtils';

interface BenefitPillProps {
    benefit: Benefit;
    card: CreditCard;
    accentColor?: string;
}

const BenefitPill = ({ benefit, card, accentColor }: BenefitPillProps) => {
    const effective = formatEffectiveRate(benefit, card);

    return (
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-background/60 border border-border/50">
            {getCategoryIcon(benefit.category)}
            <span className="text-card-foreground">{benefit.category}</span>
            <span className="font-bold" style={{ color: accentColor }}>
                {formatBenefitValue(benefit)}
            </span>
            {effective && (
                <span
                    className="text-[10px] text-muted-foreground"
                    title="Estimated cash value using a typical redemption rate for this reward currency"
                >
                    {effective}
                </span>
            )}
        </div>
    );
};

export default BenefitPill;
