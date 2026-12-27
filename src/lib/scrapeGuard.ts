/**
 * Spots a scrape that deletes cards or blanks out data, by comparing card files
 * before and after. Used by scripts/scrape-guard.ts in the weekly scrape workflow:
 * a suspicious result opens the PR as a draft instead of a normal one.
 */

// ponytail: fixed thresholds, tune them after a few real scrape runs.
export const MAX_SHRUNK_CARDS = 5; // cards that lose more than 30% of their filled fields
export const MAX_TOTAL_DROP = 0.03; // filled fields lost overall, as a fraction

type Card = { name: string };

/** Count of non-empty leaf values (null and '' count as empty). */
export const filledFields = (v: unknown): number => {
    if (v == null || v === '') return 0;
    if (typeof v !== 'object') return 1;
    return Object.values(v).reduce((n: number, x) => n + filledFields(x), 0);
};

export interface GuardResult {
    removed: string[];
    shrunk: string[];
    before: number;
    after: number;
    suspicious: boolean;
}

/** Cards are matched by name, the same key the card URL slug uses. */
export function compareCards(pairs: { before: Card[]; after: Card[] }[]): GuardResult {
    const removed: string[] = [];
    const shrunk: string[] = [];
    let before = 0;
    let after = 0;
    for (const pair of pairs) {
        const now = new Map(pair.after.map((c) => [c.name, c]));
        const old = new Set(pair.before.map((c) => c.name));
        for (const c of pair.before) {
            const b = filledFields(c);
            before += b;
            const n = now.get(c.name);
            if (!n) {
                removed.push(c.name);
                continue;
            }
            const a = filledFields(n);
            after += a;
            if (a < b * 0.7) shrunk.push(`${c.name} (${b}→${a})`);
        }
        for (const c of pair.after) if (!old.has(c.name)) after += filledFields(c);
    }
    const drop = before ? (before - after) / before : 0;
    return {
        removed,
        shrunk,
        before,
        after,
        suspicious: removed.length > 0 || shrunk.length > MAX_SHRUNK_CARDS || drop > MAX_TOTAL_DROP,
    };
}

export function formatGuardReport(r: GuardResult): string {
    const list = (xs: string[]) => (xs.length ? ` — ${xs.slice(0, 10).join(', ')}${xs.length > 10 ? ', …' : ''}` : '');
    const pct = r.before ? (((r.after - r.before) / r.before) * 100).toFixed(1) : '0.0';
    return [
        `- Cards removed: ${r.removed.length}${list(r.removed)}`,
        `- Cards that lost more than 30% of their filled fields: ${r.shrunk.length}${list(r.shrunk)}`,
        `- Filled fields: ${r.before} → ${r.after} (${pct}%)`,
    ].join('\n');
}
