import { useState } from 'react';
import { Calculator, ChevronDown, ChevronUp, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SPEND_PROFILE_CATEGORIES } from '@/lib/categories';
import { getCategoryIcon } from '@/lib/benefitUtils';
import { formatInr } from '@/lib/fees';
import { UNCAPPED_RATE_CEILING_PCT, totalMonthlySpend, type SpendProfile } from '@/lib/netValue';

/** Rough monthly spend patterns, in ₹ — a starting point, not advice. */
const PRESETS: { label: string; profile: SpendProfile }[] = [
    {
        label: 'Online-first',
        profile: { 'Online Shopping': 15000, Dining: 6000, Groceries: 6000, Utilities: 4000, General: 8000 },
    },
    {
        label: 'Commuter',
        profile: { Fuel: 8000, Groceries: 8000, Dining: 4000, Utilities: 3000, General: 10000 },
    },
    {
        label: 'Frequent flyer',
        profile: { Travel: 25000, Dining: 10000, 'Online Shopping': 8000, General: 20000 },
    },
];

interface SpendProfilePanelProps {
    profile: SpendProfile;
    onCategoryChange: (category: string, monthlyInr: number) => void;
    onProfileChange: (profile: SpendProfile) => void;
    onReset: () => void;
}

const SpendProfilePanel = ({
    profile,
    onCategoryChange,
    onProfileChange,
    onReset,
}: SpendProfilePanelProps) => {
    const monthlyTotal = totalMonthlySpend(profile);
    const [expanded, setExpanded] = useState(monthlyTotal > 0);

    return (
        <div className="bg-gradient-card rounded-xl border border-border p-5 space-y-4">
            <button
                onClick={() => setExpanded(!expanded)}
                className="flex items-center justify-between w-full"
                aria-expanded={expanded}
            >
                <span className="flex items-center gap-2 font-semibold text-foreground">
                    <Calculator className="h-4 w-4 text-financial-blue" />
                    Your spending
                </span>
                {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>

            {monthlyTotal > 0 ? (
                <p className="text-xs text-muted-foreground">
                    {formatInr(monthlyTotal)}/month — cards are ranked by estimated net annual value.
                </p>
            ) : (
                <p className="text-xs text-muted-foreground">
                    Enter typical monthly spends to rank cards by what they'd actually be worth to you,
                    after fees.
                </p>
            )}

            {expanded && (
                <>
                    <div className="flex flex-wrap gap-1.5">
                        {PRESETS.map((preset) => (
                            <Button
                                key={preset.label}
                                variant="outline"
                                size="sm"
                                className="text-xs h-7 px-2.5"
                                onClick={() => onProfileChange(preset.profile)}
                            >
                                {preset.label}
                            </Button>
                        ))}
                        {monthlyTotal > 0 && (
                            <Button
                                variant="ghost"
                                size="sm"
                                className="text-xs h-7 px-2 text-muted-foreground"
                                onClick={onReset}
                            >
                                <X className="h-3 w-3 mr-1" />
                                Clear
                            </Button>
                        )}
                    </div>

                    <div className="space-y-2">
                        {SPEND_PROFILE_CATEGORIES.map((category) => (
                            <div key={category} className="flex items-center gap-2">
                                <Label
                                    htmlFor={`spend-${category}`}
                                    className="flex items-center gap-1.5 text-xs font-normal flex-1 min-w-0"
                                >
                                    {getCategoryIcon(category)}
                                    <span className="truncate">
                                        {category === 'General' ? 'Everything else' : category}
                                    </span>
                                </Label>
                                <div className="relative w-24 shrink-0">
                                    <span className="absolute left-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                                        ₹
                                    </span>
                                    <Input
                                        id={`spend-${category}`}
                                        type="number"
                                        inputMode="numeric"
                                        min={0}
                                        step={500}
                                        value={profile[category] ?? ''}
                                        onChange={(e) => onCategoryChange(category, Number(e.target.value) || 0)}
                                        placeholder="0"
                                        className="h-8 pl-5 pr-2 text-xs"
                                    />
                                </div>
                            </div>
                        ))}
                    </div>

                    <p className="text-[10px] text-muted-foreground/80 leading-relaxed">
                        Estimates use published rates and caps. Reward points are converted at typical
                        redemption values, so point-earning cards are approximate. Partner discounts
                        ("30% off dining") are left out — they apply at selected merchants, not to all
                        your spend — and an accelerated rate with no published cap is counted at no
                        more than {UNCAPPED_RATE_CEILING_PCT}%.
                    </p>
                </>
            )}
        </div>
    );
};

export default SpendProfilePanel;
