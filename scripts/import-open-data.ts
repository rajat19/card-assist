#!/usr/bin/env tsx
/**
 * Import card data from two openly licensed datasets (both CC BY 4.0):
 *
 *   • CardAdvisor "India Credit Card Facts"   https://cardadvisor.in/data
 *   • india-credit-card-benefits (GitHub)     https://github.com/technomadindie/india-credit-card-benefits
 *
 *   npm run import:open-data                 merge into src/data/cards/*.json
 *   npm run import:open-data -- --dry-run    print the report, write nothing
 *   npm run import:open-data -- --bank=federal
 *
 * Bank-sourced data stays primary:
 *   • a card we don't have is added (published if it has benefits, else pending);
 *   • on a card we have, only fields that are null/missing are filled;
 *   • a value that disagrees with ours is NEVER overwritten — it goes to the
 *     review report (stdout + reports/open-data-review.md, gitignored);
 *   • a value this script wrote earlier is refreshed, but only while it still
 *     equals what we wrote (`openData.filled`), so a later bank edit is safe.
 *
 * No API key. Only the static /data/ files of CardAdvisor are read (its robots.txt
 * disallows /api/), and the GitHub files are fetched one by one with a pause.
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
    BANK_FILES,
    BANK_URL_PATTERNS,
    CARDS_DIR,
    DISCOVERY_SOURCES,
} from './scrape-config.js';

// ── Config ─────────────────────────────────────────────────────────────────────

const UA = 'card-assist-open-data/0.1';
const ROOT = path.resolve(import.meta.dirname, '..');
const cardsDir = path.join(ROOT, CARDS_DIR);
const REPORT_PATH = path.join(ROOT, 'reports', 'open-data-review.md');
const today = new Date().toISOString().slice(0, 10);

/** Remote dataset text goes into logs; strip control characters so it can't forge log lines. */
const logSafe = (value: unknown) => String(value).replace(/\p{Cc}/gu, ' ');

const CA_BASE = 'https://cardadvisor.in/data';
const GH_REPO = 'technomadindie/india-credit-card-benefits';
const GH_TREE = `https://api.github.com/repos/${GH_REPO}/git/trees/main?recursive=1`;
const GH_RAW = `https://raw.githubusercontent.com/${GH_REPO}/main`;
const GH_FILE_PAUSE_MS = 250;

/** Fees within ₹1 (GST/rounding, e.g. 499 vs 500) and forex within 0.05 points count as agreeing. */
export const FEE_TOLERANCE = 1;
export const FOREX_TOLERANCE = 0.05;

/** Dataset issuer id → our bank slug. Anything not listed is reported, not imported. */
const ISSUER_TO_SLUG: Record<string, string> = {
    sbi: 'sbi', axis: 'axis', rbl: 'rbl', indusind: 'indusind', hdfc: 'hdfc', au: 'au',
    idfc: 'idfc-first', 'idfc-first': 'idfc-first', bob: 'bank-of-baroda', icici: 'icici',
    kotak: 'kotak', yes: 'yes', hsbc: 'hsbc', federal: 'federal',
};

/** Where "Apply on Bank Website" goes for a card with no known page of its own. */
const FALLBACK_BANK_INDEX: Record<string, string> = {
    federal: 'https://www.federal.bank.in/credit-cards',
};

/**
 * `<slug>:<dataset key>` → `<our normalised key>`, for renames the normaliser can't
 * see. Fill from the "possible duplicates" section of the report.
 */
export const ALIASES: Record<string, string> = {};

// ── Types ──────────────────────────────────────────────────────────────────────

type Num = number | null;
interface Fee { value: Num; type: string; description?: string }
interface LoungeItem { quantity: number; precondition: string }
interface Benefit {
    category: string;
    type: 'cashback' | 'reward_points' | 'miles';
    value: number;
    perInr?: number;
    description?: string;
    conditions?: string;
    capPerMonthInr?: number | null;
    minTxnInr?: number | null;
}
interface SourceRef { name: string; url: string; license: string; snapshot: string }
interface CardRec {
    name: string;
    bankName: string;
    cardType: string;
    networks?: string[];
    benefits: Benefit[];
    feesAndCharges: Record<string, Fee | { minAnnualSpendInr: Num; description?: string } | undefined>;
    lounge?: { domestic?: LoungeItem; international?: LoungeItem };
    link: string;
    updatedAt?: string;
    dataSource?: string;
    openData?: {
        sources: SourceRef[];
        filled?: Record<string, number>;
        placeholderLink?: boolean;
        crossCheck?: { date: string; agreed: number; conflicts: string[] };
    };
    status?: string;
    [k: string]: unknown;
}

export interface OpenCard {
    dataset: 'CardAdvisor' | 'india-credit-card-benefits';
    id: string;
    slug: string;
    name: string;
    networks: string[];
    cardType: 'premium' | 'regular' | 'entry' | 'cobrand';
    /** open = can apply; invite = invitation only; unavailable = paused/closed/discontinued. */
    availability: 'open' | 'invite' | 'unavailable';
    annual: Num;
    joining: Num;
    forex: Num;
    waiverSpend: Num;
    cashAdvance: { pct: number; min: Num } | null;
    benefits: Benefit[];
    skippedRows: number;
    lounge: { domestic?: LoungeItem; international?: LoungeItem };
    link: string | null;
    asOf: string;
    source: SourceRef;
}

const NETWORKS: Record<string, string> = {
    visa: 'Visa', mastercard: 'Mastercard', rupay: 'RuPay', amex: 'American Express', diners: 'Diners Club',
};
const MIN_POINT_VALUE_PAISE = 20;
const BRANDS = ['Amazon', 'Flipkart', 'Myntra', 'Swiggy', 'Zomato', 'Uber', 'Ola', 'BookMyShow', 'BigBasket'];

// ── Name matching ──────────────────────────────────────────────────────────────

const STOP = new Set([
    'credit', 'card', 'cards', 'bank', 'the', 'of', 'and', 'visa', 'mastercard', 'rupay', 'co', 'brand', 'branded',
    'hdfc', 'axis', 'icici', 'sbi', 'idfc', 'first', 'indusind', 'kotak', 'mahindra', 'federal', 'yes', 'au',
    'small', 'finance', 'hsbc', 'rbl', 'bobcard', 'bob', 'baroda', 'bank',
]);

export function nameTokens(name: string): string[] {
    return name
        .toLowerCase()
        .replace(/&/g, ' and ')
        .replace(/\+/g, ' plus ')
        .replace(/[^a-z0-9 ]+/g, ' ')
        .split(/\s+/)
        .filter((t) => t && !STOP.has(t));
}

/** Order-preserving, spacing-insensitive key: "Money Back" and "MoneyBack" collide on purpose. */
export function normName(name: string): string {
    return nameTokens(name).join('');
}

function jaccard(a: string[], b: string[]): number {
    const A = new Set(a);
    const B = new Set(b);
    const inter = [...A].filter((t) => B.has(t)).length;
    return inter / (A.size + B.size - inter || 1);
}

export const within = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol + 1e-9;

/** Edition wording that one dataset adds and another omits ("Infinia Metal" vs "Infinia (Metal Edition)"). */
const EDITION_WORDS = new Set(['metal', 'edition']);

/** `normName` minus edition wording. Looser, so only used where a second check backs it up. */
export function looseKey(name: string): string {
    return nameTokens(name).filter((t) => !EDITION_WORDS.has(t)).join('');
}

const FEE_FIELDS: ('annual' | 'joining')[] = ['annual', 'joining'];

/** Two records can be the same card unless a fee or the network clearly differs. */
function sameCardPlausible(a: OpenCard, b: OpenCard): boolean {
    for (const f of FEE_FIELDS) {
        if (a[f] != null && b[f] != null && !within(a[f]!, b[f]!, FEE_TOLERANCE)) return false;
    }
    return !(a.networks.length && b.networks.length && !a.networks.some((n) => b.networks.includes(n)));
}

/**
 * Link records of the same card that the two datasets name differently, before they are
 * matched to our cards. Groups sharing a `looseKey` merge only when each dataset
 * contributes exactly one record and no fee/network disagrees; anything else
 * ("Diners Club Black" vs "… Metal Edition", both in one dataset) is left apart and listed.
 */
export function linkGroups(
    slug: string,
    groups: Map<string, OpenCard[]>,
): { groups: Map<string, OpenCard[]>; merged: string[]; unsure: string[] } {
    const out = new Map(groups);
    const merged: string[] = [];
    const unsure: string[] = [];
    const byLoose = new Map<string, string[]>();
    for (const [key, g] of groups) {
        const l = looseKey(g[0].name);
        byLoose.set(l, [...(byLoose.get(l) ?? []), key]);
    }
    for (const keys of byLoose.values()) {
        if (keys.length < 2) continue;
        // The dataset with per-figure issuer-document sources goes first, so its record leads.
        const records = keys.flatMap((k) => groups.get(k)!).sort((a, b) => Number(b.dataset === 'india-credit-card-benefits') - Number(a.dataset === 'india-credit-card-benefits'));
        const label = records.map((r) => `"${r.name}" (${r.dataset})`).join(' + ');
        const datasets = records.map((r) => r.dataset);
        const oneEach = new Set(datasets).size === datasets.length;
        const plausible = records.every((r) => records.every((o) => sameCardPlausible(r, o)));
        if (!oneEach || !plausible) { unsure.push(`${slug}: ${label} — same name apart from "metal/edition", but ${oneEach ? 'fees/network differ' : 'a dataset lists more than one'}`); continue; }
        for (const k of keys) out.delete(k);
        out.set(normName(records[0].name), records);
        merged.push(`${slug}: ${label}`);
    }
    // Cross-dataset names that are close but not equal: report, never merge.
    const left = [...out.values()];
    for (let i = 0; i < left.length; i++) {
        for (let j = i + 1; j < left.length; j++) {
            const [a, b] = [left[i][0], left[j][0]];
            if (a.dataset === b.dataset) continue;
            const [ta, tb] = [nameTokens(a.name), nameTokens(b.name)];
            const shared = ta.filter((t) => tb.includes(t)).length;
            if (jaccard(ta, tb) >= 0.6 || (shared >= 2 && (shared === ta.length || shared === tb.length))) {
                unsure.push(`${slug}: "${a.name}" (${a.dataset}) ≈ "${b.name}" (${b.dataset}) — not merged`);
            }
        }
    }
    return { groups: out, merged, unsure };
}

// ── HTTP ───────────────────────────────────────────────────────────────────────

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function getJson<T>(url: string, headers: Record<string, string> = {}): Promise<T> {
    let lastErr: unknown;
    for (let attempt = 1; attempt <= 3; attempt++) {
        try {
            const res = await fetch(url, {
                headers: { 'user-agent': UA, accept: 'application/json', ...headers },
                signal: AbortSignal.timeout(45_000),
            });
            if (res.ok) return (await res.json()) as T;
            // Client errors won't change on retry; a block is the site's answer, not something to work around.
            if (res.status < 500 && res.status !== 429) throw new Error(`HTTP ${res.status} for ${url}`);
            lastErr = new Error(`HTTP ${res.status} for ${url}`);
        } catch (err) {
            lastErr = err;
            if (err instanceof Error && /^HTTP 4\d\d/.test(err.message) && !err.message.startsWith('HTTP 429')) throw err;
        }
        await sleep(2000 * attempt);
    }
    throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

// ── Dataset readers ────────────────────────────────────────────────────────────

const CA_CATEGORY: Record<string, string> = {
    DEFAULT: 'General', ONLINE_SHOPPING: 'Online Shopping', TRAVEL: 'Travel', UTILITY_BILLS: 'Utilities',
    GROCERY: 'Groceries', DINING: 'Dining', INSURANCE: 'Insurance', INTERNATIONAL: 'International',
    EDUCATION: 'Education', FUEL: 'Fuel', RENT: 'Rent', OTT_SUBSCRIPTIONS: 'Entertainment', WALLET: 'Wallet Load',
    // GOVERNMENT, TOLLS, EMI, GIFT_CARDS have no canonical category: skipped.
};

const TM_CATEGORY: Record<string, string> = {
    utilities: 'Utilities', groceries: 'Groceries', insurance: 'Insurance', telecom: 'Telecom', flights: 'Flights',
    hotels: 'Hotels', dining: 'Dining', food_delivery: 'Dining', entertainment: 'Entertainment',
    education: 'Education', rent: 'Rent', fuel: 'Fuel', online_shopping: 'Online Shopping', wallet_load: 'Wallet Load',
};

const tierToType = (tier: string | null | undefined): OpenCard['cardType'] => {
    switch ((tier ?? '').toLowerCase()) {
        case 'entry': return 'entry';
        case 'premium': case 'super_premium': return 'premium';
        default: return 'regular';
    }
};

/** Brands named by a merchant-scope string: all of them if the whole scope is brands, else none. */
export function brandsInScope(scope: string): string[] {
    const parts = scope.split(/,|;|\/|&|\band\b/i).map((p) => p.replace(/\(.*?\)/g, '').trim()).filter(Boolean);
    const found = parts.map((p) => BRANDS.find((b) => new RegExp(`^${b}\\b`, 'i').test(p)));
    if (found.length && found.every(Boolean)) return [...new Set(found as string[])];
    const hits = BRANDS.filter((b) => new RegExp(`\\b${b}\\b`, 'i').test(scope));
    return hits.length === 1 && scope.length <= 60 ? hits : [];
}

interface CaCard {
    cardKey: string; name: string; issuer: string; network: string; tier: string;
    annualFeeRs: Num; joiningFeeRs: Num; feeWaiverSpendRs: Num; forexMarkupPct: Num;
    lastVerified: string; url: string; availability: string;
    rewards: { category: string; rewardType: string; ratePct: number; monthlyCapRs: Num; pointValuePaisa: Num; merchants: string | null }[];
}
interface CaLounge {
    cardKey: string; domesticVisitsPerYear: Num; domesticPerQuarter: Num; domesticUnlimited: boolean;
    internationalVisitsPerYear: Num; internationalPerQuarter: Num; internationalUnlimited: boolean;
    spendGate: string; spendGateAmountRs: Num; spendGateWindow: string | null; spendGateScope: string | null;
}

export function caBenefits(c: Pick<CaCard, 'rewards'>): { benefits: Benefit[]; skipped: number } {
    const out: Benefit[] = [];
    let skipped = 0;
    for (const r of c.rewards) {
        const base = CA_CATEGORY[r.category];
        if (!base || !(r.ratePct > 0)) { skipped++; continue; }
        let categories = [base];
        if (r.merchants) {
            const brands = brandsInScope(r.merchants);
            // A rate limited to some other merchants must not be shown as covering the whole category.
            if (!brands.length) { skipped++; continue; }
            categories = brands;
        }
        const pv = r.pointValuePaisa;
        // Points worth under 20 paise would be re-valued at the app's ₹0.25 default and inflate the rate: keep the effective %.
        const isPoints = r.rewardType !== 'CASHBACK' && pv != null && pv >= MIN_POINT_VALUE_PAISE;
        const type: Benefit['type'] = !isPoints ? 'cashback' : r.rewardType === 'AIRLINE_MILES' ? 'miles' : 'reward_points';
        // ratePct is the effective return; points per ₹100 = ratePct × 100 / (paise per point).
        const value = isPoints ? Math.round(((r.ratePct * 100) / pv!) * 100) / 100 : r.ratePct;
        for (const category of categories) {
            out.push({
                category, type, value,
                description: `Effective ${r.ratePct}% of spend${isPoints ? `, points valued at ₹${pv! / 100}` : ''} (CardAdvisor)`,
                // The cap is in ₹ of reward only for cashback rows; for points/miles rows the unit is unclear.
                ...(type === 'cashback' && r.monthlyCapRs != null ? { capPerMonthInr: r.monthlyCapRs } : {}),
            });
        }
    }
    return { benefits: dedupeBenefits(out), skipped };
}

function dedupeBenefits(list: Benefit[]): Benefit[] {
    const best = new Map<string, Benefit>();
    for (const b of list) {
        const k = `${b.category}|${b.type}`;
        const cur = best.get(k);
        if (!cur || b.value > cur.value) best.set(k, b);
    }
    return [...best.values()];
}

function caLounge(l: CaLounge | undefined): OpenCard['lounge'] {
    if (!l) return {};
    const gate = l.spendGate === 'gated' && l.spendGateAmountRs
        ? `Requires ₹${l.spendGateAmountRs.toLocaleString('en-IN')} spend${l.spendGateWindow ? ` (${l.spendGateWindow.replace(/-/g, ' ')})` : ''}`
        : '';
    const q = (unlimited: boolean, perYear: Num, perQuarter: Num): number | null =>
        unlimited ? null : perYear ?? (perQuarter != null ? perQuarter * 4 : null);
    const dom = q(l.domesticUnlimited, l.domesticVisitsPerYear, l.domesticPerQuarter);
    const intl = q(l.internationalUnlimited, l.internationalVisitsPerYear, l.internationalPerQuarter);
    return {
        ...(dom ? { domestic: { quantity: dom, precondition: l.spendGateScope && l.spendGateScope !== 'domestic' && l.spendGateScope !== 'all' ? '' : gate } } : {}),
        ...(intl ? { international: { quantity: intl, precondition: l.spendGateScope && l.spendGateScope !== 'international' && l.spendGateScope !== 'all' ? '' : gate } } : {}),
    };
}

export function readCardAdvisor(
    cards: { cards: CaCard[]; asOf: string },
    lounges: { cards: CaLounge[] },
    unmapped: Map<string, number>,
): OpenCard[] {
    const loungeBy = new Map(lounges.cards.map((l) => [l.cardKey, l]));
    const out: OpenCard[] = [];
    for (const c of cards.cards) {
        const slug = ISSUER_TO_SLUG[c.issuer.toLowerCase()];
        if (!slug) { unmapped.set(`CardAdvisor:${c.issuer}`, (unmapped.get(`CardAdvisor:${c.issuer}`) ?? 0) + 1); continue; }
        const { benefits, skipped } = caBenefits(c);
        out.push({
            dataset: 'CardAdvisor', id: c.cardKey, slug, name: c.name,
            networks: [NETWORKS[c.network.toLowerCase()]].filter(Boolean),
            cardType: tierToType(c.tier),
            availability: c.availability === 'OPEN' ? 'open' : c.availability === 'INVITE_ONLY' ? 'invite' : 'unavailable',
            annual: c.annualFeeRs, joining: c.joiningFeeRs, forex: c.forexMarkupPct, waiverSpend: c.feeWaiverSpendRs || null,
            cashAdvance: null, benefits, skippedRows: skipped, lounge: caLounge(loungeBy.get(c.cardKey)),
            link: null, asOf: c.lastVerified,
            source: { name: 'CardAdvisor', url: c.url, license: 'CC BY 4.0', snapshot: cards.asOf },
        });
    }
    return out;
}

interface TmCard {
    id: string; issuer: string; name: string; status: string; networks: string[]; tier: string | null;
    cobrand_partner: string | null; last_verified: string;
    fees: {
        joining: { amount_inr: Num }; annual: { amount_inr: Num };
        annual_waiver: { spend_inr: Num } | null; forex_markup_pct: Num;
        cash_advance: { pct: Num; min_inr: Num } | null;
    };
    reward_currency: { type: string };
    earn_rules: {
        label: string;
        match: { all_spend?: boolean; categories?: string[]; merchants?: string[]; via?: unknown; modes?: unknown };
        rate: { type: string; units?: number; per_inr?: number; pct?: number };
        min_transaction_inr?: Num;
    }[];
    lounge_access?: {
        type: string; visits: Num; unlimited?: boolean; period: string | null;
        spend_condition_inr?: Num; spend_condition_period?: string | null;
    }[];
    sources?: { url: string; kind: string }[];
}

const TM_PERIOD_PER_YEAR: Record<string, number> = { quarter: 4, calendar_year: 1, card_year: 1, statement_cycle: 12, month: 12 };

export function tmBenefits(c: Pick<TmCard, 'earn_rules' | 'reward_currency'>): { benefits: Benefit[]; skipped: number } {
    const out: Benefit[] = [];
    let skipped = 0;
    for (const r of c.earn_rules) {
        const m = r.match;
        // Portal-only or mode-restricted rules would overstate a card's everyday rate.
        if (m.via || m.modes) { skipped++; continue; }
        let categories: string[] = [];
        if (m.all_spend) categories = ['General'];
        else if (m.merchants?.length) {
            const brands = m.merchants.map((x) => BRANDS.find((b) => b.toLowerCase() === x.toLowerCase()));
            if (brands.every(Boolean)) categories = brands as string[];
        } else if (m.categories?.length) {
            categories = m.categories.map((x) => TM_CATEGORY[x]).filter(Boolean);
        }
        if (!categories.length) { skipped++; continue; }

        let type: Benefit['type'];
        let value: number;
        let perInr: number | undefined;
        if (r.rate.type === 'percent') {
            value = r.rate.pct ?? 0; type = 'cashback';
        } else if (r.rate.type === 'per_spend' && r.rate.units && r.rate.per_inr) {
            value = r.rate.units; perInr = r.rate.per_inr === 100 ? undefined : r.rate.per_inr;
            type = c.reward_currency.type === 'miles' ? 'miles' : c.reward_currency.type === 'cashback' ? 'cashback' : 'reward_points';
        } else { skipped++; continue; }
        if (!(value > 0)) { skipped++; continue; }
        for (const category of categories) {
            out.push({
                category, type, value, ...(perInr ? { perInr } : {}),
                description: r.label.slice(0, 160),
                ...(r.min_transaction_inr ? { minTxnInr: r.min_transaction_inr } : {}),
            });
        }
    }
    return { benefits: dedupeBenefits(out), skipped };
}

function tmLounge(c: TmCard): OpenCard['lounge'] {
    const pick = (type: string): LoungeItem | undefined => {
        const l = c.lounge_access?.find((x) => x.type === type);
        const mult = l?.period ? TM_PERIOD_PER_YEAR[l.period] : undefined;
        if (!l || l.unlimited || !l.visits || !mult) return undefined;
        const gate = l.spend_condition_inr
            ? `Requires ₹${l.spend_condition_inr.toLocaleString('en-IN')} spend${l.spend_condition_period ? ` per ${l.spend_condition_period.replace(/_/g, ' ')}` : ''}`
            : '';
        return { quantity: l.visits * mult, precondition: gate };
    };
    return { ...(pick('domestic_airport') ? { domestic: pick('domestic_airport') } : {}), ...(pick('international_airport') ? { international: pick('international_airport') } : {}) };
}

export function readTm(c: TmCard, snapshot: string, unmapped: Map<string, number>): OpenCard | null {
    const slug = ISSUER_TO_SLUG[c.issuer.toLowerCase()];
    if (!slug) { unmapped.set(`india-credit-card-benefits:${c.issuer}`, (unmapped.get(`india-credit-card-benefits:${c.issuer}`) ?? 0) + 1); return null; }
    const { benefits, skipped } = tmBenefits(c);
    const page = c.sources?.find((s) => s.kind === 'issuer_page')?.url ?? null;
    return {
        dataset: 'india-credit-card-benefits', id: c.id, slug, name: c.name,
        networks: c.networks.map((n) => NETWORKS[n.toLowerCase()]).filter(Boolean),
        cardType: c.cobrand_partner ? 'cobrand' : tierToType(c.tier),
        availability: c.status === 'active' || c.status === 'phasing_out' ? 'open' : 'unavailable',
        annual: c.fees.annual.amount_inr, joining: c.fees.joining.amount_inr, forex: c.fees.forex_markup_pct,
        waiverSpend: c.fees.annual_waiver?.spend_inr || null, // 0 = nothing to waive, not a threshold
        cashAdvance: c.fees.cash_advance?.pct != null ? { pct: c.fees.cash_advance.pct, min: c.fees.cash_advance.min_inr ?? null } : null,
        benefits, skippedRows: skipped, lounge: tmLounge(c), link: page, asOf: c.last_verified,
        source: {
            name: 'india-credit-card-benefits',
            url: `https://github.com/${GH_REPO}/blob/main/data/cards/${c.issuer}/${c.id}.json`,
            license: 'CC BY 4.0', snapshot,
        },
    };
}

// ── Merge ──────────────────────────────────────────────────────────────────────

export interface Conflict {
    bank: string; card: string; field: string; ours: number; theirs: number; dataset: string;
    oursSource: string; flag?: string;
}

interface FieldDef {
    key: string;
    tol: number;
    get: (c: CardRec) => Num;
    set: (c: CardRec, v: number, o: OpenCard) => void;
    open: (o: OpenCard) => Num;
}

const feeField = (key: string, type: 'fixed' | 'percentage', open: (o: OpenCard) => Num, tol: number): FieldDef => ({
    key, tol, open,
    get: (c) => (c.feesAndCharges[key] as Fee | undefined)?.value ?? null,
    set: (c, v, o) => {
        // Any old description ("Unstated in scrape…") described the null we are replacing.
        // A dataset's explicit 0 is a real claim; the wording keeps normalize-cards from turning it into null.
        const description =
            key === 'cashWithdrawal' && v > 0 && o.cashAdvance?.min != null ? `${v}% (Min. ₹${o.cashAdvance.min})`
            : v === 0 && key === 'forex' ? 'No markup on foreign spends (open dataset)'
            : v === 0 && key === 'cashWithdrawal' ? 'No fee on cash advance (open dataset)'
            : undefined;
        c.feesAndCharges[key] = { value: v, type, ...(description ? { description } : {}) };
    },
});

const FIELDS: FieldDef[] = [
    feeField('annual', 'fixed', (o) => o.annual, FEE_TOLERANCE),
    feeField('joining', 'fixed', (o) => o.joining, FEE_TOLERANCE),
    feeField('forex', 'percentage', (o) => o.forex, FOREX_TOLERANCE),
    feeField('cashWithdrawal', 'percentage', (o) => o.cashAdvance?.pct ?? null, FOREX_TOLERANCE),
    {
        key: 'annualFeeWaiver.minAnnualSpendInr', tol: FEE_TOLERANCE, open: (o) => o.waiverSpend,
        get: (c) => (c.feesAndCharges.annualFeeWaiver as { minAnnualSpendInr: Num } | undefined)?.minAnnualSpendInr ?? null,
        set: (c, v) => {
            const prev = c.feesAndCharges.annualFeeWaiver as { minAnnualSpendInr: Num; description?: string } | undefined;
            c.feesAndCharges.annualFeeWaiver = { ...prev, minAnnualSpendInr: v };
        },
    },
];

const sourceLabel = (c: CardRec) => `${c.dataSource ?? 'manual'}${c.updatedAt ? ` ${c.updatedAt}` : ''}`;

function addSource(card: CardRec, s: SourceRef) {
    const od = (card.openData ??= { sources: [] });
    if (!od.sources.some((x) => x.name === s.name)) od.sources.push(s);
    else od.sources = od.sources.map((x) => (x.name === s.name ? s : x));
}

export interface MergeStats { filled: number; refreshed: number; conflicts: number; agreed: number }

/**
 * Merge a group of open records (same real card, best source first) into one of
 * our cards. Mutates `card`; returns what happened.
 */
export function mergeInto(card: CardRec, group: OpenCard[], bank: string, conflicts: Conflict[]): MergeStats {
    const stats: MergeStats = { filled: 0, refreshed: 0, conflicts: 0, agreed: 0 };
    const owned = card.openData?.filled ?? {};
    const filled: Record<string, number> = { ...owned };
    const used = new Set<OpenCard>();
    const compared = new Set<OpenCard>();
    const disagreed: string[] = [];

    for (const f of FIELDS) {
        const candidates = group.filter((o) => f.open(o) != null);
        if (!candidates.length) continue;
        const pick = candidates[0];
        const theirs = f.open(pick)!;
        const ours = f.get(card);

        if (ours == null) {
            f.set(card, theirs, pick);
            filled[f.key] = theirs; stats.filled++; used.add(pick);
        } else if (owned[f.key] === ours && ours !== theirs) {
            f.set(card, theirs, pick); // we wrote it last time and nobody has touched it since
            filled[f.key] = theirs; stats.refreshed++; used.add(pick);
        } else if (within(ours, theirs, f.tol)) {
            stats.agreed++; compared.add(pick);
        } else {
            stats.conflicts++; compared.add(pick); disagreed.push(f.key);
            conflicts.push({
                bank, card: card.name, field: f.key, ours, theirs, dataset: pick.dataset, oursSource: sourceLabel(card),
                ...(ours === 0 && theirs > 0 ? { flag: 'ours 0, theirs >0: probable null→0 bug' } : {}),
            });
        }
        // Two open datasets that disagree with each other are worth a look too.
        for (const other of candidates.slice(1)) {
            const o2 = f.open(other)!;
            if (!within(theirs, o2, f.tol)) {
                conflicts.push({
                    bank, card: card.name, field: f.key, ours: theirs, theirs: o2, dataset: `${other.dataset} vs ${pick.dataset}`,
                    oursSource: 'open-vs-open',
                });
            }
        }
    }

    // Networks and lounge: fill only what is missing.
    const first = <T>(pick: (o: OpenCard) => T | undefined | null | false) => {
        for (const o of group) { const v = pick(o); if (v) { used.add(o); return v; } }
        return undefined;
    };
    if (!card.networks?.length) {
        const n = first((o) => o.networks.length > 0 && o.networks);
        if (n) { card.networks = n; stats.filled++; }
    }
    for (const kind of ['domestic', 'international'] as const) {
        if (card.lounge?.[kind]) continue;
        const l = first((o) => o.lounge[kind]);
        if (l) { card.lounge = { ...card.lounge, [kind]: l }; stats.filled++; }
    }

    // A pending stub (no benefits yet) is promoted when an open source has some.
    // Benefits are the scraper's to correct later; it overwrites them and sets dataSource back.
    const ownsBenefits = card.dataSource === 'open-data' && owned.benefits === card.benefits.length;
    if (card.benefits.length === 0 || ownsBenefits) {
        const src = group.find((o) => o.benefits.length > 0);
        if (src && JSON.stringify(src.benefits) !== JSON.stringify(card.benefits)) {
            const wasStub = card.status === 'pending';
            card.benefits = src.benefits;
            filled.benefits = src.benefits.length;
            used.add(src);
            if (wasStub) {
                card.status = 'published';
                card.dataSource = 'open-data';
                card.cardType = src.cardType;
                stats.filled++;
            } else stats.refreshed++;
        }
    }

    // Record the comparison itself, so the UI can say "cross-checked" instead of
    // calling a bank-sourced card stale when open data agrees with it.
    if (compared.size) {
        for (const o of compared) addSource(card, o.source);
        card.openData!.crossCheck = {
            date: [...compared].map((o) => o.source.snapshot).sort((a, b) => a.localeCompare(b)).pop()!,
            agreed: stats.agreed,
            conflicts: disagreed,
        };
    }

    if (used.size) {
        for (const o of used) addSource(card, o.source);
        card.openData!.filled = filled;
        if (card.dataSource === 'open-data') card.updatedAt = [...used].map((o) => o.asOf).sort((a, b) => a.localeCompare(b)).pop();
    }
    return stats;
}

function newCard(group: OpenCard[], bankName: string, slug: string): CardRec {
    const lead = group[0];
    const benefitsSrc = group.find((o) => o.benefits.length > 0);
    const placeholder = !group.some((o) => o.link);
    const link = group.find((o) => o.link)?.link
        ?? DISCOVERY_SOURCES[slug]?.listingUrls[0] ?? FALLBACK_BANK_INDEX[slug] ?? lead.source.url;
    const card: CardRec = {
        name: lead.name, bankName,
        cardType: group.find((o) => o.cardType === 'cobrand')?.cardType ?? lead.cardType,
        networks: lead.networks.length ? lead.networks : undefined,
        benefits: benefitsSrc?.benefits ?? [],
        feesAndCharges: {
            annual: { value: null, type: 'fixed' }, joining: { value: null, type: 'fixed' },
            cashWithdrawal: { value: null, type: 'percentage' }, forex: { value: null, type: 'percentage' },
        },
        link,
        updatedAt: group.map((o) => o.asOf).sort((a, b) => a.localeCompare(b)).pop(),
        dataSource: 'open-data',
        status: benefitsSrc ? 'published' : 'pending',
    };
    if (!card.networks) delete card.networks;
    const filled: Record<string, number> = benefitsSrc ? { benefits: benefitsSrc.benefits.length } : {};
    const sources: SourceRef[] = [];
    mergeInto(card, group, bankName, []); // fills fees/lounge, records provenance
    Object.assign(filled, card.openData?.filled ?? {});
    for (const o of group) if (!sources.some((s) => s.name === o.source.name)) sources.push(o.source);
    card.openData = { sources, filled, ...(placeholder ? { placeholderLink: true } : {}) };
    return card;
}

// ── Main ───────────────────────────────────────────────────────────────────────

interface BankStats {
    added: number; addedPending: number; promoted: number; filled: number; refreshed: number;
    conflicts: number; heldDuplicates: number; skippedUnavailable: number;
}
const emptyStats = (): BankStats => ({ added: 0, addedPending: 0, promoted: 0, filled: 0, refreshed: 0, conflicts: 0, heldDuplicates: 0, skippedUnavailable: 0 });

function parseArgs() {
    const args = process.argv.slice(2);
    const bank = args.find((a) => a.startsWith('--bank='))?.split('=')[1];
    return { dryRun: args.includes('--dry-run'), bank };
}

async function loadOpenCards(unmapped: Map<string, number>): Promise<OpenCard[]> {
    console.log('⬇  CardAdvisor (static /data/ files)');
    const cards = await getJson<{ cards: CaCard[]; asOf: string }>(`${CA_BASE}/cards.json`);
    await sleep(1000);
    const lounges = await getJson<{ cards: CaLounge[] }>(`${CA_BASE}/lounges.json`);
    const ca = readCardAdvisor(cards, lounges, unmapped);
    console.log(`   ${logSafe(cards.cards.length)} cards, snapshot ${logSafe(cards.asOf)}`);

    console.log('⬇  india-credit-card-benefits (GitHub)');
    const ghHeaders: Record<string, string> = { accept: 'application/vnd.github+json' };
    if (process.env.GITHUB_TOKEN) ghHeaders.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
    const tree = await getJson<{ tree: { path: string }[]; truncated?: boolean }>(GH_TREE, ghHeaders);
    if (tree.truncated) throw new Error('GitHub tree listing was truncated');
    const files = tree.tree.map((t) => t.path).filter((p) => /^data\/cards\/[^/]+\/[^/]+\.json$/.test(p));
    const tm: OpenCard[] = [];
    for (const file of files) {
        const card = await getJson<TmCard>(`${GH_RAW}/${file}`);
        const oc = readTm(card, today, unmapped);
        if (oc) tm.push(oc);
        await sleep(GH_FILE_PAUSE_MS);
    }
    console.log(`   ${files.length} card files`);
    // The dataset with per-figure issuer-document sources goes first, so it wins ties.
    return [...tm, ...ca];
}

const readBank = (slug: string): CardRec[] => {
    const p = path.join(cardsDir, BANK_FILES[slug]);
    return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf-8')) : [];
};

async function main() {
    const { dryRun, bank } = parseArgs();
    const slugs = bank ? [bank] : [...new Set(Object.keys(BANK_FILES))];
    for (const s of slugs) if (!BANK_FILES[s]) { console.error(`Unknown bank "${s}". Available: ${Object.keys(BANK_FILES).join(', ')}`); process.exit(1); }
    console.log(`\n📥 Open-data import — ${dryRun ? 'DRY RUN' : 'LIVE'}\n`);

    const unmapped = new Map<string, number>();
    const open = await loadOpenCards(unmapped);

    const allNames = new Set<string>();
    const banks = new Map<string, CardRec[]>();
    for (const s of Object.keys(BANK_FILES)) {
        const cards = readBank(s);
        banks.set(s, cards);
        for (const c of cards) allNames.add(c.name.toLowerCase());
    }

    const conflicts: Conflict[] = [];
    const stats = new Map<string, BankStats>();
    const duplicates: string[] = [];
    const ambiguous: string[] = [];
    const crossMerged: string[] = [];
    const unsure: string[] = [];
    const notAdded: string[] = [];
    const changedBanks = new Set<string>();

    for (const slug of slugs) {
        const st = emptyStats(); stats.set(slug, st);
        const cards = banks.get(slug)!;
        const bankName = BANK_URL_PATTERNS.find(([, s]) => s === slug)?.[2] ?? slug;

        const strictGroups = new Map<string, OpenCard[]>();
        for (const o of open.filter((x) => x.slug === slug)) {
            const key = ALIASES[`${slug}:${normName(o.name)}`] ?? normName(o.name);
            strictGroups.set(key, [...(strictGroups.get(key) ?? []), o]);
        }
        const linked = linkGroups(slug, strictGroups);
        const groups = linked.groups;
        crossMerged.push(...linked.merged);
        unsure.push(...linked.unsure);
        const ours = new Map<string, CardRec[]>();
        for (const c of cards) ours.set(normName(c.name), [...(ours.get(normName(c.name)) ?? []), c]);
        const claimed = new Set([...strictGroups.keys()].filter((k) => ours.has(k)));

        for (const [key, group] of groups) {
            // A merged group answers to every member's name.
            const memberKeys = new Set(group.map((o) => ALIASES[`${slug}:${normName(o.name)}`] ?? normName(o.name)));
            let hits = [...new Set([key, ...memberKeys])].flatMap((k) => ours.get(k) ?? []);
            if (!hits.length) {
                // No exact name: a stub (or an earlier import) that differs only by edition wording is the same card.
                // Bank-sourced published cards never match this loosely: a metal variant must not fill a plain card.
                const lk = looseKey(group[0].name);
                const cands = cards.filter((c) =>
                    looseKey(c.name) === lk && (c.status === 'pending' || c.dataSource === 'open-data') && !claimed.has(normName(c.name)),
                );
                if (cands.length > 1) { ambiguous.push(`${slug}: "${group[0].name}" matches ${cands.map((h) => `"${h.name}"`).join(', ')} (ignoring metal/edition)`); continue; }
                if (cands.length === 1) {
                    const c = cands[0];
                    const fees = (k: 'annual' | 'joining') => (c.feesAndCharges[k] as Fee | undefined)?.value ?? null;
                    const clash = group.some((o) => FEE_FIELDS.some((f) => o[f] != null && fees(f) != null && !within(o[f]!, fees(f)!, FEE_TOLERANCE)));
                    if (clash) { unsure.push(`${slug}: "${group[0].name}" ≈ our "${c.name}" (ignoring metal/edition) but fees differ — not merged`); }
                    else { hits = [c]; crossMerged.push(`${slug}: "${group[0].name}" → our "${c.name}"`); }
                }
            }
            if (hits.length > 1) { ambiguous.push(`${slug}: "${group[0].name}" matches ${hits.map((h) => `"${h.name}"`).join(', ')}`); continue; }
            if (hits.length === 1) {
                const card = hits[0];
                const before = JSON.stringify(card);
                const wasPending = card.status === 'pending';
                const r = mergeInto(card, group, slug, conflicts);
                st.filled += r.filled; st.refreshed += r.refreshed; st.conflicts += r.conflicts;
                if (wasPending && card.status === 'published') st.promoted++;
                if (JSON.stringify(card) !== before) changedBanks.add(slug);
                continue;
            }
            // New card.
            const live = group.filter((o) => o.availability !== 'unavailable');
            if (!live.length) { st.skippedUnavailable++; continue; }
            const tokens = nameTokens(group[0].name);
            const near = cards.find((c) => jaccard(tokens, nameTokens(c.name)) >= 0.67);
            if (near) { st.heldDuplicates++; duplicates.push(`${slug}: "${group[0].name}" ≈ "${near.name}"`); continue; }
            if (allNames.has(group[0].name.toLowerCase())) { duplicates.push(`${slug}: "${group[0].name}" name already used elsewhere`); st.heldDuplicates++; continue; }
            const card = newCard(live, bankName, slug);
            allNames.add(card.name.toLowerCase());
            cards.push(card);
            changedBanks.add(slug);
            if (card.status === 'published') st.added++; else { st.addedPending++; notAdded.push(`${slug}: "${card.name}" has no mappable benefits → pending`); }
        }
    }

    if (!dryRun) {
        for (const slug of changedBanks) {
            fs.writeFileSync(path.join(cardsDir, BANK_FILES[slug]), JSON.stringify(banks.get(slug), null, 2) + '\n', 'utf-8');
        }
    }

    // ── Report ──
    const lines: string[] = [];
    const row = (s: string, st: BankStats) => `| ${s} | ${st.added} | ${st.addedPending} | ${st.promoted} | ${st.filled} | ${st.refreshed} | ${st.conflicts} | ${st.heldDuplicates} | ${st.skippedUnavailable} |`;
    lines.push('# Open-data import review', '', `Run ${today}${dryRun ? ' (dry run — nothing written)' : ''}. Sources: CardAdvisor and india-credit-card-benefits, both CC BY 4.0.`, '');
    lines.push('| bank | added | added pending | stubs promoted | fields filled | refreshed | conflicts | held (possible duplicate) | skipped (paused/closed) |', '|---|---|---|---|---|---|---|---|---|');
    for (const [s, st] of stats) lines.push(row(s, st));
    lines.push('', `## Conflicts — ours kept (${conflicts.length})`, '');
    if (conflicts.length) {
        lines.push('| bank | card | field | ours | theirs | dataset | our source | flag |', '|---|---|---|---|---|---|---|---|');
        for (const c of conflicts) lines.push(`| ${c.bank} | ${c.card} | ${c.field} | ${c.ours} | ${c.theirs} | ${c.dataset} | ${c.oursSource} | ${c.flag ?? ''} |`);
    } else lines.push('None.');
    const section = (title: string, items: string[]) => { lines.push('', `## ${title} (${items.length})`, '', ...(items.length ? items.map((i) => `- ${i}`) : ['None.'])); };
    section('Same card found under different names — merged', crossMerged);
    section('Unsure — not merged (check by hand, then add an ALIASES entry or ignore)', unsure);
    section('Possible duplicates held back — add an ALIASES entry or ignore', duplicates);
    section('Ambiguous matches — skipped', ambiguous);
    section('Added as pending (no mappable benefits)', notAdded);
    section('Issuers with no bank file — not imported', [...unmapped].map(([k, n]) => `${k}: ${n} card${n === 1 ? '' : 's'}`));
    const report = lines.join('\n') + '\n';

    fs.mkdirSync(path.dirname(REPORT_PATH), { recursive: true });
    fs.writeFileSync(REPORT_PATH, report, 'utf-8');
    console.log('\n' + report);
    console.log(`Report: ${path.relative(ROOT, REPORT_PATH)}`);

    const total = [...stats.values()].reduce((a, s) => ({
        added: a.added + s.added, addedPending: a.addedPending + s.addedPending, promoted: a.promoted + s.promoted,
        filled: a.filled + s.filled, refreshed: a.refreshed + s.refreshed, conflicts: a.conflicts + s.conflicts,
        heldDuplicates: a.heldDuplicates + s.heldDuplicates, skippedUnavailable: a.skippedUnavailable + s.skippedUnavailable,
    }), emptyStats());
    if (process.env.GITHUB_OUTPUT) {
        const summary = `${total.added} cards added, ${total.promoted} stubs promoted, ${total.filled} fields filled, ${total.conflicts} conflicts kept for review`;
        fs.appendFileSync(process.env.GITHUB_OUTPUT, `summary=${summary}\n`);
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    main().catch((err) => {
        console.error('Fatal error:', err);
        process.exit(1);
    });
}
