import { useCompare } from '@/contexts/CompareContext';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { getBankColor } from '@/data/bankIcons';
import BankLogo from '@/components/BankLogo';
import ScoreBadge from '@/components/ScoreBadge';
import { scoreCard } from '@/lib/cardScore';
import { Check, X, Scale } from 'lucide-react';
import { Button } from '@/components/ui/button';
import BenefitPill from '@/components/BenefitPill';
import PerkItem from '@/components/PerkItem';
import { annualFeeWaiverText, formatFee } from '@/lib/fees';
import { baseRate, headlineRate, formatRatePct } from '@/lib/rewardValue';
import { estimateNetValue, formatSignedInr, hasSpend } from '@/lib/netValue';
import { readStoredProfile } from '@/hooks/use-spend-profile';
import { formatBenefitValue } from '@/lib/benefitUtils';

interface CompareDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
}

export function CompareDialog({ open, onOpenChange }: CompareDialogProps) {
    const { selectedCards, toggleCardToCompare } = useCompare();
    // Read on each open render: Index owns the profile and persists every change,
    // so a second hook instance here would freeze at the value from app load.
    const profile = open ? readStoredProfile() : {};
    const showNetValue = hasSpend(profile);

    if (selectedCards.length === 0) return null;



    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-[95vw] md:max-w-4xl lg:max-w-5xl h-[90vh] flex flex-col p-0 gap-0">
                <DialogHeader className="px-6 py-4 border-b shrink-0">
                    <DialogTitle className="text-xl">Compare Credit Cards</DialogTitle>
                </DialogHeader>

                <ScrollArea className="flex-1" type="scroll">
                    <div className="p-6 overflow-x-auto">
                        {/* 
              By converting this to a true CSS Grid table layout rather than flex columns,
              we strictly guarantee perfect vertical alignment pixel-for-pixel across all rows, 
              preventing horizontal edge-overflow artifacts and varying column heights.
            */}
                        <div
                            className="grid gap-x-4 pb-4"
                            style={{
                                gridTemplateColumns: `140px repeat(${selectedCards.length}, 1fr)`
                            }}
                        >
                            {/* --- ROW: Header --- */}
                            <div className="sticky left-0 bg-background z-20"></div>
                            {selectedCards.map(card => {
                                const bankColor = getBankColor(card.bankName);
                                return (
                                    <div key={`header-${card.name}`} className="h-[180px] p-5 rounded-t-xl border-x border-t border-border/50 flex flex-col relative shadow-[0_2px_10px_-3px_rgba(0,0,0,0.05)]" style={{ backgroundColor: `${bankColor.bg}10` }}>
                                        <div className="absolute inset-0 rounded-xl" style={{ backgroundColor: `${bankColor.bg}`, opacity: 0.15 }}></div>
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            className="absolute right-2 top-2 h-8 w-8 rounded-full hover:bg-background/80 z-10"
                                            onClick={() => toggleCardToCompare(card)}
                                        >
                                            <X className="h-4 w-4" />
                                        </Button>
                                        <div className="flex items-center gap-3 mb-3 shrink-0 z-10">
                                            <div className="w-10 h-10 rounded-lg bg-background flex items-center justify-center shadow-sm border border-border/40">
                                                <BankLogo bankName={card.bankName} className="w-6 h-6" />
                                            </div>
                                            <Badge variant="secondary" className="bg-background/80">{card.cardType}</Badge>
                                        </div>
                                        <h3 className="font-semibold text-base leading-tight break-words pr-6 z-10" style={{ color: bankColor.accent }}>
                                            {card.name}
                                        </h3>
                                        <p className="text-sm text-foreground/70 mt-auto z-10 font-medium">{card.bankName}</p>
                                    </div>
                                );
                            })}


                            {/* --- ROW: Score --- */}
                            <div className="sticky left-0 bg-background z-10 flex items-center font-medium text-muted-foreground border-b border-border/50 py-5">
                                Score
                            </div>
                            {selectedCards.map(card => {
                                const score = scoreCard(card);
                                return (
                                    <div key={`score-${card.name}`} className="flex items-center gap-3 border-x border-b border-border/50 p-5 bg-background">
                                        <ScoreBadge score={score} />
                                        <span className="text-[11px] text-muted-foreground leading-snug">
                                            {score.parts.map(p => `${p.label} ${Math.round(p.points)}/${p.max}`).join(' · ')}
                                        </span>
                                    </div>
                                );
                            })}

                            {/* --- ROW: Joining Fee --- */}
                            <div className="sticky left-0 bg-background z-10 flex items-center font-medium text-muted-foreground border-b border-border/50 py-5">
                                Joining Fee
                            </div>
                            {selectedCards.map(card => (
                                <div key={`joining-${card.name}`} className="flex items-center font-semibold border-x border-b border-border/50 p-5 bg-background">
                                    {formatFee(card.feesAndCharges.joining, 'Free')}
                                </div>
                            ))}


                            {/* --- ROW: Annual Fee --- */}
                            <div className="sticky left-0 bg-background z-10 flex items-center font-medium text-muted-foreground border-b border-border/50 py-5">
                                Annual Fee
                            </div>
                            {selectedCards.map(card => (
                                <div key={`annual-${card.name}`} className="flex flex-col justify-center font-semibold border-x border-b border-border/50 p-5 bg-background">
                                    <span>{formatFee(card.feesAndCharges.annual, 'Lifetime Free')}</span>
                                    {annualFeeWaiverText(card.feesAndCharges) && (
                                        <span className="text-[11px] font-normal text-muted-foreground mt-1">
                                            {annualFeeWaiverText(card.feesAndCharges)}
                                        </span>
                                    )}
                                </div>
                            ))}


                            {/* --- ROW: Forex Markup --- */}
                            <div className="sticky left-0 bg-background z-10 flex items-center font-medium text-muted-foreground border-b border-border/50 py-5">
                                Forex Markup
                            </div>
                            {selectedCards.map(card => (
                                <div key={`forex-${card.name}`} className="flex items-center font-semibold border-x border-b border-border/50 p-5 bg-background">
                                    {formatFee(card.feesAndCharges.forex, 'Zero markup')}
                                </div>
                            ))}


                            {/* --- ROW: Key Earning Rate --- */}
                            <div className="sticky left-0 bg-background z-10 font-medium text-muted-foreground py-6 border-b border-border/50">
                                Key Earning Rate
                            </div>
                            {selectedCards.map(card => {
                                const top = headlineRate(card);
                                const base = baseRate(card);
                                return (
                                    <div key={`earn-${card.name}`} className="h-full border-x border-b border-border/50 p-5 bg-background flex flex-col justify-center">
                                        <div className="p-3.5 rounded-xl bg-muted/40 border border-border/60 text-sm">
                                            {top ? (
                                                <div>
                                                    <span className="font-bold text-foreground">
                                                        {formatBenefitValue(top.benefit)}
                                                    </span>{' '}
                                                    on <span className="font-medium text-foreground/80">{top.benefit.category}</span>
                                                    <span className="block text-xs text-muted-foreground mt-0.5">
                                                        ≈{formatRatePct(top.ratePct)} effective
                                                    </span>
                                                </div>
                                            ) : 'Not published'}
                                            {base && base.benefit !== top?.benefit && (
                                                <div className="text-muted-foreground mt-1.5 text-xs font-medium">
                                                    Base: {formatBenefitValue(base.benefit)} (≈{formatRatePct(base.ratePct)})
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}

                            {/* --- ROW: Estimated net value (only with a spend profile) --- */}
                            {showNetValue && (
                                <>
                                    <div className="sticky left-0 bg-background z-10 flex items-center font-medium text-muted-foreground border-b border-border/50 py-5">
                                        Est. net value / year
                                    </div>
                                    {selectedCards.map(card => {
                                        const estimate = estimateNetValue(card, profile);
                                        return (
                                            <div key={`net-${card.name}`} className="flex flex-col justify-center border-x border-b border-border/50 p-5 bg-background">
                                                <span className={`font-bold ${estimate.netAnnualValueInr >= 0 ? 'text-emerald-600 dark:text-emerald-500' : 'text-destructive'}`}>
                                                    {formatSignedInr(estimate.netAnnualValueInr)}
                                                </span>
                                                <span className="text-[11px] text-muted-foreground mt-1">
                                                    {formatSignedInr(estimate.annualRewardInr)} rewards −{' '}
                                                    {formatSignedInr(estimate.effectiveAnnualFeeInr)} fee
                                                    {estimate.waiverApplied && ' (waived)'}
                                                </span>
                                            </div>
                                        );
                                    })}
                                </>
                            )}


                            {/* --- ROW: Benefits & Perks --- */}
                            <div className="sticky left-0 bg-background z-10 font-medium text-muted-foreground py-6 border-b border-border/50">
                                Benefits & Perks
                            </div>
                            {selectedCards.map(card => {
                                const bankColor = getBankColor(card.bankName);
                                return (
                                    <div key={`perks-${card.name}`} className="h-full pb-2 border-x border-b border-border/50 p-5 bg-background flex flex-col gap-5">
                                        {card.benefits && card.benefits.length > 0 && (
                                            <div className="space-y-2.5">
                                                <h4 className="text-[13px] uppercase tracking-wider font-semibold text-muted-foreground">Key Benefits</h4>
                                                <div className="flex flex-wrap gap-1.5">
                                                    {card.benefits.map((benefit, i) => (
                                                        <BenefitPill key={i} benefit={benefit} card={card} accentColor={bankColor.accent} />
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                        {card.perks && card.perks.length > 0 && (
                                            <div className="space-y-2.5">
                                                <h4 className="text-[13px] uppercase tracking-wider font-semibold text-muted-foreground mt-2">Perks</h4>
                                                <ul className="space-y-3">
                                                    {card.perks.map((perk, i) => (
                                                        <PerkItem key={i} perk={perk} />
                                                    ))}
                                                </ul>
                                            </div>
                                        )}
                                        {(!card.benefits || card.benefits.length === 0) && (!card.perks || card.perks.length === 0) && (
                                            <div className="text-sm text-muted-foreground italic">No listed benefits or perks</div>
                                        )}
                                    </div>
                                );
                            })}


                            {/* --- ROW: Apply Button --- */}
                            <div className="sticky left-0 bg-background z-20"></div>
                            {selectedCards.map(card => {
                                const bankColor = getBankColor(card.bankName);
                                return (
                                    <div key={`apply-${card.name}`} className="flex items-end p-5 border-x border-b border-border/50 rounded-b-xl bg-background shadow-[0_4px_10px_-3px_rgba(0,0,0,0.05)]">
                                        <Button
                                            className="w-full shadow-md font-semibold text-[15px] hover:brightness-110 active:scale-95 transition-all h-[44px]"
                                            style={{ backgroundColor: bankColor.accent, color: 'white' }}
                                            onClick={() => window.open(card.link, '_blank')}
                                        >
                                            Apply Now
                                        </Button>
                                    </div>
                                );
                            })}

                        </div>
                    </div>
                </ScrollArea>
            </DialogContent>
        </Dialog>
    );
}
