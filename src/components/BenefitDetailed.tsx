import { Benefit, CreditCard } from '@/types/creditcard';
import {
    getCategoryIcon,
    getBenefitTypeLabel,
    formatBenefitValue,
    formatEffectiveRate,
} from '@/lib/benefitUtils';
import { formatInr } from '@/lib/fees';

interface BenefitDetailedProps {
    benefit: Benefit;
    card: CreditCard;
    accentColor?: string;
}

const BenefitDetailed = ({ benefit, card, accentColor }: BenefitDetailedProps) => {
    const effective = formatEffectiveRate(benefit, card);
    const cap = benefit.capPerMonthInr ?? benefit.capPerYearInr;
    const capLabel = benefit.capPerMonthInr != null ? 'month' : 'year';

    return (
        <div className="flex gap-3 p-3 rounded-lg border border-border/50 bg-background shadow-sm">
            <div className="mt-0.5">
                {getCategoryIcon(benefit.category, 'lg')}
            </div>
            <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-medium text-foreground">{benefit.category}</span>
                    <span className="text-sm font-bold" style={{ color: accentColor }}>
                        {formatBenefitValue(benefit)}
                    </span>
                    {effective && (
                        <span
                            className="text-[11px] text-muted-foreground"
                            title="Estimated cash value using a typical redemption rate for this reward currency"
                        >
                            {effective}
                        </span>
                    )}
                    <span className="text-[10px] uppercase tracking-wider text-muted-foreground/70 font-medium">
                        {getBenefitTypeLabel(benefit.type)}
                    </span>
                </div>
                {benefit.description && (
                    <p className="text-xs text-muted-foreground leading-relaxed mt-1">{benefit.description}</p>
                )}
                {cap != null && (
                    <p className="text-xs text-amber-600 dark:text-amber-500 mt-1">
                        Capped at {formatInr(cap)} per {capLabel}
                    </p>
                )}
                {benefit.conditions && (
                    <p className="text-[11px] text-muted-foreground/80 leading-relaxed mt-1 italic">
                        {benefit.conditions}
                    </p>
                )}
            </div>
        </div>
    );
};

export default BenefitDetailed;
