import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { CreditCard } from '@/types/creditcard';

/** Data older than this is flagged — bank fees and rates change often. */
export const STALE_AFTER_DAYS = 120;

export function dataAgeDays(date?: string): number | null {
    if (!date) return null;
    const parsed = Date.parse(date);
    if (Number.isNaN(parsed)) return null;
    return Math.floor((Date.now() - parsed) / 86_400_000);
}

const FIELD_LABELS: Record<string, string> = {
    annual: 'annual fee',
    joining: 'joining fee',
    forex: 'forex markup',
    cashWithdrawal: 'cash withdrawal fee',
};

export interface DataStatus {
    tone: 'ok' | 'checked' | 'warn';
    /** A few words for the card grid. */
    short: string;
    /** The full sentence for the details sheet. */
    long: string;
}

const fmtDate = (iso: string) =>
    new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

/**
 * How much to trust a card's figures. A bank-sourced card that open data has
 * since agreed with is not "stale" — its scrape is old, but the numbers were
 * independently re-checked. Disagreements are called out by field.
 */
export function dataStatus(card: CreditCard): DataStatus {
    const age = dataAgeDays(card.updatedAt);
    const check = card.openData?.crossCheck;
    const checkAge = dataAgeDays(check?.date);

    if (check && check.conflicts.length > 0) {
        const fields = check.conflicts.map((f) => FIELD_LABELS[f] ?? f).join(', ');
        return {
            tone: 'warn',
            short: 'Sources disagree',
            long: `Open data (${fmtDate(check.date)}) disagrees on the ${fields}. We show the bank-sourced figure — verify on the bank site.`,
        };
    }
    if (age != null && age <= STALE_AFTER_DAYS) {
        return card.dataSource === 'open-data'
            ? { tone: 'ok', short: '', long: `From open data, last updated ${fmtDate(card.updatedAt!)}. Not yet confirmed against the bank's own page.` }
            : { tone: 'ok', short: '', long: `Checked against the bank site on ${fmtDate(card.updatedAt!)}.` };
    }
    if (check && checkAge != null && checkAge <= STALE_AFTER_DAYS) {
        return {
            tone: 'checked',
            short: '',
            long: `Fees and rates cross-checked with open data on ${fmtDate(check.date)}${age != null ? `; bank page last read ${age} days ago` : ''}.`,
        };
    }
    return {
        tone: 'warn',
        short: age == null ? 'Unverified' : `${age} days old`,
        long: age == null
            ? 'We have no check date for this card — verify on the bank site.'
            : `Last checked ${age} days ago — verify on the bank site.`,
    };
}

/** Full sentence, for the details sheet. */
const StaleDataBadge = ({ card }: { card: CreditCard }) => {
    const status = dataStatus(card);
    const Icon = status.tone === 'warn' ? AlertTriangle : CheckCircle2;
    const colour =
        status.tone === 'warn' ? 'text-amber-600 dark:text-amber-500' : 'text-muted-foreground';
    return (
        <div className={`flex items-start gap-1.5 text-[11px] ${colour}`}>
            <Icon className="h-3 w-3 shrink-0 mt-0.5" />
            <span>{status.long}</span>
        </div>
    );
};

/** A few words on the grid card, only when there's something to warn about. */
export const StaleDataFlag = ({ card }: { card: CreditCard }) => {
    const status = dataStatus(card);
    if (status.tone !== 'warn') return null;
    return (
        <span
            className="inline-flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-500"
            title={status.long}
        >
            <AlertTriangle className="h-3 w-3" />
            {status.short}
        </span>
    );
};

export default StaleDataBadge;
