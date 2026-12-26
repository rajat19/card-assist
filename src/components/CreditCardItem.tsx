import { useMemo, useState } from 'react';
import { CreditCard } from '@/types/creditcard';
import { Card } from '@/components/ui/card';
import { ExternalLink, Sparkles, Scale, Trophy } from 'lucide-react';
import { getBankColor } from '@/data/bankIcons';
import { useCompare } from '@/contexts/CompareContext';
import BenefitPill from '@/components/BenefitPill';
import BankLogo from '@/components/BankLogo';
import ScoreBadge from '@/components/ScoreBadge';
import { CardDetailsSheet } from '@/components/CardDetailsSheet';
import { StaleDataFlag } from '@/components/StaleDataBadge';
import { Button } from '@/components/ui/button';
import { formatFee, formatInrShort } from '@/lib/fees';
import { baseRate, headlineRate, isSpendReturn, ratedBenefits, formatRatePct } from '@/lib/rewardValue';
import { scoreCard } from '@/lib/cardScore';
import { formatSignedInr, type NetValueEstimate } from '@/lib/netValue';
import type { BestFor } from '@/lib/bestFor';

interface CreditCardItemProps {
  card: CreditCard;
  rank?: number;
  aiReason?: string;
  /** Present when the visitor has entered a spend profile. */
  netValue?: NetValueEstimate;
  /** Strongest top-3 category placement across the catalogue, if any. */
  bestFor?: BestFor;
}

/** Category benefits shown on the grid card; the rest live in the details sheet. */
const VISIBLE_BENEFITS = 2;

const Stat = ({ label, value, sub }: { label: string; value: string; sub?: string }) => (
  <div className="flex flex-col min-w-0 p-2 rounded-lg bg-background/60">
    <span className="text-[11px] text-muted-foreground">{label}</span>
    <span className="font-semibold text-sm text-card-foreground truncate">{value}</span>
    {sub && <span className="text-[10px] text-muted-foreground truncate" title={sub}>{sub}</span>}
  </div>
);

const CreditCardItem = ({ card, rank, aiReason, netValue, bestFor }: CreditCardItemProps) => {
  const [sheetOpen, setSheetOpen] = useState(false);
  const { toggleCardToCompare, isComparing, canAddMore } = useCompare();
  const bankColor = getBankColor(card.bankName);

  const score = useMemo(() => scoreCard(card), [card]);
  const base = baseRate(card);
  const best = headlineRate(card);
  const fees = card.feesAndCharges;
  const waiverAt = fees.annualFeeWaiver?.minAnnualSpendInr;
  const domestic = card.lounge?.domestic?.quantity ?? 0;
  const international = card.lounge?.international?.quantity ?? 0;

  // The best few category earn rates, not the base rate (it has its own tile).
  const topBenefits = ratedBenefits(card)
    .filter((r) => isSpendReturn(r.benefit) && r.benefit.category !== 'General')
    .map((r) => r.benefit);
  const shown = topBenefits.slice(0, VISIBLE_BENEFITS);
  const hidden = card.benefits.length + (card.perks?.length ?? 0) - shown.length - (base ? 1 : 0);

  const openSheet = () => setSheetOpen(true);

  return (
    <>
      <Card
        className="relative overflow-hidden shadow-card hover:shadow-card-hover transition-all duration-300 border-0
                   hover:-translate-y-0.5 h-full flex flex-col p-4 pl-5 gap-3"
        style={{ background: bankColor.bg }}
      >
        <div className="absolute left-0 top-0 bottom-0 w-1" style={{ background: bankColor.border }} />

        {/* Header: the title is the button that opens details, so the other
            buttons below are siblings, not nested inside another button. */}
        <div className="flex items-start gap-3">
          <div
            className="p-2 rounded-lg border shrink-0"
            style={{ borderColor: `${bankColor.accent}33` }}
          >
            <BankLogo bankName={card.bankName} className="h-7 w-7" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-semibold leading-snug text-card-foreground">
              <button
                onClick={openSheet}
                className="text-left hover:text-financial-blue focus-visible:outline-none focus-visible:underline after:absolute after:inset-0"
              >
                {rank != null && <span className="text-muted-foreground mr-1">#{rank}</span>}
                {card.name}
              </button>
            </h3>
            <p className="text-xs text-muted-foreground">
              {card.bankName} · <span className="capitalize">{card.cardType}</span>
            </p>
            {bestFor && (
              <span
                className="mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium
                           bg-amber-100 text-amber-900 dark:bg-amber-400/15 dark:text-amber-300"
                title={`#${bestFor.rank} of all cards for ${bestFor.category} (${formatRatePct(bestFor.ratePct)})`}
              >
                <Trophy className="h-3 w-3" aria-hidden />
                Best for {bestFor.category}
              </span>
            )}
          </div>
          <ScoreBadge score={score} />
        </div>

        {aiReason && (
          <div
            className="flex items-start gap-2 p-2 rounded-lg text-xs"
            style={{ borderLeft: `3px solid ${bankColor.accent}` }}
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0 mt-0.5" style={{ color: bankColor.accent }} />
            <span className="text-card-foreground/80 leading-snug">{aiReason}</span>
          </div>
        )}

        {netValue && (
          <div
            className="flex items-baseline justify-between px-2.5 py-2 rounded-lg bg-background/70 border border-border/50"
            title={`${formatSignedInr(netValue.annualRewardInr)} rewards − ${formatSignedInr(netValue.effectiveAnnualFeeInr)} annual fee`}
          >
            <span className="text-xs text-muted-foreground">
              Worth to you / year
              {netValue.waiverApplied && ' · fee waived'}
              {(netValue.hasAssumedCaps || netValue.hasUnknownFees) && ' · approx'}
            </span>
            <span className={`text-sm font-bold ${netValue.netAnnualValueInr >= 0 ? 'text-emerald-600 dark:text-emerald-500' : 'text-destructive'}`}>
              {formatSignedInr(netValue.netAnnualValueInr)}
            </span>
          </div>
        )}

        <div className="grid grid-cols-3 gap-2">
          <Stat
            label="Rewards"
            value={base ? formatRatePct(base.ratePct) : best ? formatRatePct(best.ratePct) : '—'}
            sub={best && best.benefit.category !== 'General' ? `up to ${formatRatePct(best.ratePct)}` : 'everyday spend'}
          />
          <Stat
            label="Annual fee"
            value={formatFee(fees.annual, 'Free')}
            sub={waiverAt != null ? `waived at ${formatInrShort(waiverAt)}` : fees.joining.value ? `joining ${formatFee(fees.joining)}` : undefined}
          />
          {domestic || international ? (
            <Stat label="Lounges / yr" value={`${domestic || 0} + ${international || 0}`} sub="domestic + intl" />
          ) : (
            <Stat label="Forex" value={formatFee(fees.forex, '0%')} sub="markup" />
          )}
        </div>

        {shown.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {shown.map((benefit, i) => (
              <BenefitPill key={i} benefit={benefit} card={card} accentColor={bankColor.accent} />
            ))}
          </div>
        )}

        <div className="mt-auto pt-3 border-t border-border/50 flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="flex-1 relative z-10"
            onClick={() => window.open(card.link, '_blank', 'noopener')}
          >
            Apply <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
          </Button>
          <Button
            variant={isComparing(card) ? 'secondary' : 'outline'}
            size="sm"
            className="shrink-0 relative z-10"
            onClick={() => toggleCardToCompare(card)}
            disabled={!isComparing(card) && !canAddMore}
            aria-pressed={isComparing(card)}
            title={isComparing(card) ? 'Remove from compare' : 'Add to compare'}
          >
            <Scale className="h-3.5 w-3.5" />
          </Button>
          <div className="relative z-10 flex flex-col items-end gap-0.5 ml-auto">
            {hidden > 0 && (
              <button onClick={openSheet} className="text-[11px] text-muted-foreground hover:text-foreground">
                +{hidden} more
              </button>
            )}
            <StaleDataFlag card={card} />
          </div>
        </div>
      </Card>

      <CardDetailsSheet card={card} open={sheetOpen} onOpenChange={setSheetOpen} />
    </>
  );
};

export default CreditCardItem;
