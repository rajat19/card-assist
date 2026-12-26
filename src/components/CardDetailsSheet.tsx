import { CreditCard, Perk, Benefit } from '@/types/creditcard';
import {
    Sheet,
    SheetContent,
    SheetHeader,
    SheetTitle,
    SheetDescription,
} from '@/components/ui/sheet';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { getBankColor, getBankColorHSL } from '@/data/bankIcons';
import BenefitDetailed from '@/components/BenefitDetailed';
import PerkItem from '@/components/PerkItem';
import { ExternalLink, CreditCard as CardIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import PerkItemIcon from './PerkItemIcon';
import CardImagePlaceholder from './CardImagePlaceholder';
import StaleDataBadge from '@/components/StaleDataBadge';
import ScoreBadge from '@/components/ScoreBadge';
import { scoreCard } from '@/lib/cardScore';
import { annualFeeWaiverText, formatFee, isKnownFee } from '@/lib/fees';

interface CardDetailsSheetProps {
    card: CreditCard | null;
    open: boolean;
    onOpenChange: (open: boolean) => void;
}

export function CardDetailsSheet({ card, open, onOpenChange }: CardDetailsSheetProps) {
    if (!card) return null;

    const bankColor = getBankColor(card.bankName);
    const hsl = getBankColorHSL(card.bankName);
    const waiver = annualFeeWaiverText(card.feesAndCharges);

    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            <SheetContent side="right" className="w-full sm:w-[450px] sm:max-w-[450px] p-0 flex flex-col h-full overflow-hidden">
                {/* Header Section with Card Image */}
                <div
                    className="shrink-0 border-b overflow-hidden"
                    style={{
                        background: `linear-gradient(180deg, hsla(${hsl.h}, ${hsl.s}%, ${hsl.l}%, 0.08) 0%, transparent 100%)`,
                    }}
                >
                    {/* Card Image */}
                    <CardImagePlaceholder card={card} />

                    {/* Card Info */}
                    <SheetHeader className="text-left px-6 pb-5 space-y-2">
                        <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                                <SheetTitle className="text-xl leading-tight mb-1" style={{ color: bankColor.accent }}>
                                    {card.name}
                                </SheetTitle>
                                <SheetDescription className="text-sm">
                                    {card.bankName}
                                </SheetDescription>
                            </div>
                            <Badge variant="secondary" className="capitalize shrink-0 mt-1">
                                {card.cardType}
                            </Badge>
                        </div>
                    </SheetHeader>
                </div>

                {/* Scrollable Content */}
                <ScrollArea className="flex-1 px-6 py-6" type="scroll">
                    <div className="space-y-8 pb-10">
                        {/* Score breakdown — what the number on the grid card is made of */}
                        {(() => {
                            const score = scoreCard(card);
                            return (
                                <div className="space-y-3">
                                    <div className="flex items-center gap-3">
                                        <ScoreBadge score={score} size="lg" />
                                        <div>
                                            <h4 className="text-sm font-semibold text-foreground">CardAssist score</h4>
                                            <p className="text-xs text-muted-foreground">
                                                For an average spender. Add your spending for a personal estimate.
                                            </p>
                                        </div>
                                    </div>
                                    <div className="space-y-2">
                                        {score.parts.map((part) => (
                                            <div key={part.key}>
                                                <div className="flex justify-between text-xs">
                                                    <span className="font-medium text-foreground">{part.label}</span>
                                                    <span className="text-muted-foreground">{part.points} / {part.max}</span>
                                                </div>
                                                <div className="h-1.5 rounded-full bg-muted overflow-hidden mt-1">
                                                    <div
                                                        className="h-full rounded-full"
                                                        style={{ width: `${(part.points / part.max) * 100}%`, background: bankColor.accent }}
                                                    />
                                                </div>
                                                <p className="text-[11px] text-muted-foreground mt-0.5">{part.detail}</p>
                                            </div>
                                        ))}
                                    </div>
                                    {score.missing.length > 0 && (
                                        <p className="text-[11px] text-muted-foreground/80">
                                            {score.missing.join(' and ')} not listed — scored at half marks.
                                        </p>
                                    )}
                                </div>
                            );
                        })()}

                        {/* Description */}
                        {card.description && (
                            <div className="text-sm text-foreground/90 leading-relaxed italic border-l-2 pl-3 py-1" style={{ borderColor: bankColor.accent }}>
                                "{card.description}"
                            </div>
                        )}

                        {/* Fees */}
                        <div className="space-y-3">
                            <h4 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Fees & Charges</h4>
                            <div className="grid grid-cols-2 gap-3">
                                <div className="p-3 rounded-lg bg-muted/50 border border-border/50">
                                    <span className="block text-xs text-muted-foreground mb-1">Joining Fee</span>
                                    <span className="font-medium text-foreground">
                                        {formatFee(card.feesAndCharges.joining, 'Free')}
                                    </span>
                                </div>
                                <div className="p-3 rounded-lg bg-muted/50 border border-border/50">
                                    <span className="block text-xs text-muted-foreground mb-1">Annual Fee</span>
                                    <span className="font-medium text-foreground">
                                        {formatFee(card.feesAndCharges.annual, 'Lifetime Free')}
                                    </span>
                                    {waiver && (
                                        <span className="block text-[11px] text-muted-foreground mt-1">{waiver}</span>
                                    )}
                                </div>
                                <div className="p-3 rounded-lg bg-muted/50 border border-border/50">
                                    <span className="block text-xs text-muted-foreground mb-1">Forex Markup</span>
                                    <span className="font-medium text-foreground">
                                        {formatFee(card.feesAndCharges.forex, 'Zero markup')}
                                    </span>
                                </div>
                                <div className="p-3 rounded-lg bg-muted/50 border border-border/50">
                                    <span className="block text-xs text-muted-foreground mb-1">Cash Withdrawal</span>
                                    <span className="font-medium text-foreground">
                                        {formatFee(card.feesAndCharges.cashWithdrawal, 'Nil')}
                                    </span>
                                </div>
                            </div>
                            {!isKnownFee(card.feesAndCharges.annual) && (
                                <p className="text-[11px] text-muted-foreground/80">
                                    "Not listed" means the bank's page didn't state the charge — it does not
                                    mean the card is free.
                                </p>
                            )}
                        </div>

                        {/* Earning Rates */}
                        {card.benefits && card.benefits.length > 0 && (
                            <div className="space-y-3">
                                <h4 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Earning Rates</h4>
                                <div className="space-y-2">
                                    {card.benefits.map((benefit: Benefit, i: number) => (
                                        <BenefitDetailed key={i} benefit={benefit} card={card} accentColor={bankColor.accent} />
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Perks */}
                        {card.perks && card.perks.length > 0 && (
                            <div className="space-y-3">
                                <h4 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Features & Privileges</h4>
                                <div className="space-y-4">
                                    {card.perks.map((perk: Perk, i: number) => (
                                        <div key={i} className="flex gap-3 p-3 rounded-lg border border-border/50 bg-background shadow-sm">
                                            <PerkItemIcon perk={perk} />
                                            <div>
                                                <h5 className="text-sm font-medium text-foreground mb-1">{perk.title}</h5>
                                                {perk.description && perk.description !== perk.title && (
                                                    <p className="text-xs text-muted-foreground leading-relaxed">{perk.description}</p>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Lounge access */}
                        {(card.lounge?.domestic || card.lounge?.international) && (
                            <div className="space-y-3">
                                <h4 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Lounge Access</h4>
                                <div className="grid grid-cols-2 gap-3">
                                    {card.lounge.domestic && (
                                        <div className="p-3 rounded-lg bg-muted/50 border border-border/50">
                                            <span className="block text-xs text-muted-foreground mb-1">Domestic</span>
                                            <span className="font-medium text-foreground">
                                                {card.lounge.domestic.quantity} visits / year
                                            </span>
                                            {card.lounge.domestic.precondition && (
                                                <span className="block text-[11px] text-muted-foreground mt-1">
                                                    {card.lounge.domestic.precondition}
                                                </span>
                                            )}
                                        </div>
                                    )}
                                    {card.lounge.international && (
                                        <div className="p-3 rounded-lg bg-muted/50 border border-border/50">
                                            <span className="block text-xs text-muted-foreground mb-1">International</span>
                                            <span className="font-medium text-foreground">
                                                {card.lounge.international.quantity} visits / year
                                            </span>
                                            {card.lounge.international.precondition && (
                                                <span className="block text-[11px] text-muted-foreground mt-1">
                                                    {card.lounge.international.precondition}
                                                </span>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        <StaleDataBadge card={card} />

                        {/* Data Source Info */}
                        <div className="text-xs text-muted-foreground/50 pt-4 border-t border-border/30 text-center">
                            Last updated: {card.updatedAt || 'N/A'} • Source:{' '}
                            {card.dataSource === 'open-data'
                                ? `open data (${card.openData?.sources.map((s) => s.name).join(', ')}, CC BY 4.0)`
                                : card.dataSource || 'manual'}
                            {card.openData && card.dataSource !== 'open-data'
                                ? ` + open data (${card.openData.sources.map((s) => s.name).join(', ')})`
                                : ''}
                        </div>
                    </div>
                </ScrollArea>

                {/* Footer actions */}
                <div className="p-4 border-t bg-background shrink-0 shadow-[0_-4px_10px_-4px_rgba(0,0,0,0.1)]">
                    <Button
                        className="w-full h-12 text-base font-medium"
                        style={{ backgroundColor: bankColor.accent, color: 'white' }}
                        onClick={() => window.open(card.link, '_blank')}
                    >
                        Apply on Bank Website <ExternalLink className="ml-2 h-4 w-4" />
                    </Button>
                </div>
            </SheetContent>
        </Sheet>
    );
}
