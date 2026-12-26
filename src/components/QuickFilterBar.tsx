import { X } from 'lucide-react';
import type { CardFilters } from '@/components/CardFilters';
import { formatInrShort } from '@/lib/fees';
import { QUICK_FILTERS, defaultFilters, type QuickFilterKey } from '@/lib/quickFilters';

interface QuickFilterBarProps {
    quick: QuickFilterKey[];
    onQuickChange: (quick: QuickFilterKey[]) => void;
    filters: CardFilters;
    onFiltersChange: (filters: CardFilters) => void;
    ceilings: { joining: number; annual: number };
}

const chip = 'inline-flex items-center gap-1 h-7 px-3 rounded-full border text-xs font-medium whitespace-nowrap transition-colors';
const idle = `${chip} border-border bg-background text-foreground hover:bg-muted`;
const active = `${chip} border-financial-blue bg-financial-blue/15 text-foreground`;

const range = (label: string, [lo, hi]: [number, number]) => `${label} ${formatInrShort(lo)}–${formatInrShort(hi)}`;

/** One-tap filters, plus a removable chip for every active sidebar filter. */
const QuickFilterBar = ({ quick, onQuickChange, filters, onFiltersChange, ceilings }: QuickFilterBarProps) => {
    const toggle = (key: QuickFilterKey) =>
        onQuickChange(quick.includes(key) ? quick.filter((k) => k !== key) : [...quick, key]);

    const sidebarChips: { label: string; next: CardFilters }[] = [
        ...filters.banks.map((b) => ({ label: b, next: { ...filters, banks: filters.banks.filter((x) => x !== b) } })),
        ...filters.cardTypes.map((t) => ({
            label: t.charAt(0).toUpperCase() + t.slice(1),
            next: { ...filters, cardTypes: filters.cardTypes.filter((x) => x !== t) },
        })),
        ...filters.benefitCategories.map((c) => ({
            label: c,
            next: { ...filters, benefitCategories: filters.benefitCategories.filter((x) => x !== c) },
        })),
    ];
    if (filters.joiningFeeRange[0] > 0 || filters.joiningFeeRange[1] < ceilings.joining) {
        sidebarChips.push({
            label: range('Joining', filters.joiningFeeRange),
            next: { ...filters, joiningFeeRange: [0, ceilings.joining] },
        });
    }
    if (filters.annualFeeRange[0] > 0 || filters.annualFeeRange[1] < ceilings.annual) {
        sidebarChips.push({
            label: range('Annual', filters.annualFeeRange),
            next: { ...filters, annualFeeRange: [0, ceilings.annual] },
        });
    }

    const anyActive = quick.length > 0 || sidebarChips.length > 0;

    return (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Quick filters">
            {QUICK_FILTERS.map(({ key, label }) => {
                const on = quick.includes(key);
                return (
                    <button key={key} type="button" className={on ? active : idle} aria-pressed={on} onClick={() => toggle(key)}>
                        {label}
                        {on && <X className="h-3 w-3" aria-hidden />}
                    </button>
                );
            })}
            {sidebarChips.map(({ label, next }) => (
                <button
                    key={label}
                    type="button"
                    className={active}
                    onClick={() => onFiltersChange(next)}
                    aria-label={`Remove filter ${label}`}
                >
                    {label}
                    <X className="h-3 w-3" aria-hidden />
                </button>
            ))}
            {anyActive && (
                <button
                    type="button"
                    className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground underline-offset-2 hover:underline"
                    onClick={() => {
                        onQuickChange([]);
                        onFiltersChange(defaultFilters(ceilings));
                    }}
                >
                    Clear
                </button>
            )}
        </div>
    );
};

export default QuickFilterBar;
