#!/usr/bin/env tsx
/**
 * One-pass normaliser for the card JSON files. Idempotent — safe to re-run
 * after every scrape.
 *
 *   npx tsx scripts/normalize-cards.ts            # rewrite files
 *   npx tsx scripts/normalize-cards.ts --dry-run  # report only
 *
 * What it does:
 *  1. Canonicalises benefit/perk categories (Grocery → Groceries, etc).
 *  2. Separates "charge is nil" from "we don't know": a 0 whose description
 *     hedges ("not specified", "assumed", "confirm") becomes null, as does a 0
 *     on forex / cash-withdrawal / fuel-surcharge, where a genuine zero is
 *     implausible and unstated. Annual/joining keep an unhedged 0 — lifetime-
 *     free cards are real and the pages say so.
 *  3. Extracts spend-based annual fee waivers already present in fee prose into
 *     a structured `annualFeeWaiver` field.
 *  4. Records the accrual basis when a page quotes points per ₹200 rather than
 *     per ₹100 — otherwise those rates read as double what they are.
 *  5. Reclassifies "cashback" entries whose own text says they're a discount
 *     ("10% instant discount on BookMyShow") — partner offers aren't earn rates.
 *  6. Stamps `status: "published"` and writes a stable key order.
 */

import fs from 'node:fs';
import path from 'node:path';
import { BANK_FILES, CARDS_DIR } from './scrape-config.js';
import { normalizeCategory } from '../src/lib/categories';

const ROOT = path.resolve(import.meta.dirname, '..');
const cardsDir = path.join(ROOT, CARDS_DIR);
const dryRun = process.argv.includes('--dry-run');

type Fee = { value: number | null; type?: string; description?: string };
type Benefit = {
    category: string;
    type?: string;
    value?: number;
    perInr?: number;
    description?: string;
    [k: string]: unknown;
};
type Card = Record<string, unknown> & {
    name: string;
    benefits?: Benefit[];
    perks?: { category: string;[k: string]: unknown }[];
    feesAndCharges: Record<string, Fee | unknown>;
};

const changes: string[] = [];
const problems: string[] = [];

/** Fee fields where an unstated 0 is implausible and should read as unknown. */
const IMPLAUSIBLE_ZERO_FIELDS = new Set(['forex', 'cashWithdrawal', 'fuelTransaction']);
const HEDGE = /not\s*(specified|listed|found|available|mentioned)|assumed|confirm|unknown|unclear|n\/a|verify|tbd/i;
const AFFIRMATIVE_ZERO = /lifetime\s*free|\bltf\b|\bnil\b|\bzero\b|no\s*(markup|fee|charge|annual)|free\b|waived/i;

function normalizeFee(field: string, fee: Fee | undefined, cardName: string): Fee | undefined {
    if (!fee || typeof fee !== 'object') return fee;
    const description = fee.description?.trim();
    if (fee.value !== 0) {
        return description ? { ...fee, description } : { ...fee, description: undefined };
    }

    const hedged = !!description && HEDGE.test(description);
    const affirmed = !!description && AFFIRMATIVE_ZERO.test(description) && !hedged;

    const shouldNull = hedged || (IMPLAUSIBLE_ZERO_FIELDS.has(field) && !affirmed);
    if (!shouldNull) return description ? { ...fee, description } : { ...fee, description: undefined };

    changes.push(
        `${cardName}: feesAndCharges.${field} 0 → null${description ? ` (${description})` : ' (no source text)'}`,
    );
    return { ...fee, value: null, description };
}

/** Pull "waived on spends over ₹3 lakh" style prose into a structured field. */
function extractWaiver(annual: Fee | undefined, cardName: string) {
    const text = annual?.description;
    if (!text || !/waive/i.test(text)) return undefined;

    const match = text.match(/waiv\w*[^₹]{0,60}₹\s*([\d,.]+)\s*(lakhs?|lacs?|crores?|cr)?/i);
    if (!match) {
        problems.push(`${cardName}: annual fee mentions a waiver but no amount could be parsed — "${text}"`);
        return { minAnnualSpendInr: null, description: text };
    }

    const digits = Number(match[1].replace(/,/g, ''));
    if (!Number.isFinite(digits)) return { minAnnualSpendInr: null, description: text };

    const unit = match[2]?.toLowerCase() ?? '';
    const multiplier = /^lakh|^lac/.test(unit) ? 100_000 : /^crore|^cr/.test(unit) ? 10_000_000 : 1;
    const minAnnualSpendInr = Math.round(digits * multiplier);

    changes.push(`${cardName}: annualFeeWaiver → ₹${minAnnualSpendInr.toLocaleString('en-IN')}`);
    return { minAnnualSpendInr, description: text };
}

const ACCRUAL_TYPES = new Set(['reward_points', 'miles']);

/**
 * "12 EDGE Reward points per ₹200" is 6 points per ₹100. The value stays as the
 * bank quotes it and `perInr` records the basis, so re-running is a no-op.
 */
function withAccrualBasis(benefit: Benefit, cardName: string): Benefit {
    if (!ACCRUAL_TYPES.has(String(benefit.type))) return benefit;
    const match = benefit.description?.match(/per\s*₹\s*([\d,]+)/i);
    if (!match) return benefit;

    const basis = Number(match[1].replace(/,/g, ''));
    if (!Number.isFinite(basis) || basis <= 0 || basis === 100) return benefit;
    if (benefit.perInr === basis) return benefit;

    changes.push(
        `${cardName}: ${benefit.category} accrual is per ₹${basis}, not ₹100 — perInr recorded`,
    );
    return { ...benefit, perInr: basis };
}

/** A "cashback" whose description calls it a discount or "% off" is a partner offer. */
function withDiscountType(benefit: Benefit, cardName: string): Benefit {
    if (benefit.type !== 'cashback') return benefit;
    if (!/\bdiscount\b|\d\s*%\s*off\b/i.test(benefit.description ?? '')) return benefit;
    changes.push(`${cardName}: ${benefit.category} ${benefit.value}% cashback → discount (${benefit.description})`);
    return { ...benefit, type: 'discount' };
}

function normalizeCategories(
    entries: { category: string;[k: string]: unknown }[] | undefined,
    cardName: string,
    kind: string,
) {
    if (!Array.isArray(entries)) return entries;
    return entries.map((entry) => {
        const canonical = normalizeCategory(entry.category);
        if (!canonical) {
            problems.push(`${cardName}: unknown ${kind} category "${entry.category}"`);
            return entry;
        }
        if (canonical !== entry.category) {
            changes.push(`${cardName}: ${kind} category "${entry.category}" → "${canonical}"`);
        }
        return { ...entry, category: canonical };
    });
}

/** Stable key order so scraper diffs stay readable. */
const CARD_KEY_ORDER = [
    'name', 'bankName', 'cardType', 'networks', 'description',
    'benefits', 'perks', 'feesAndCharges', 'lounge', 'link',
    'updatedAt', 'dataSource', 'openData', 'status',
];

function orderKeys(card: Card): Card {
    const ordered: Record<string, unknown> = {};
    for (const key of CARD_KEY_ORDER) if (key in card) ordered[key] = card[key];
    for (const key of Object.keys(card)) if (!(key in ordered)) ordered[key] = card[key];
    return ordered as Card;
}

function normalizeCard(card: Card): Card {
    const fees = { ...card.feesAndCharges } as Record<string, Fee | undefined>;
    for (const field of Object.keys(fees)) {
        if (field === 'annualFeeWaiver') continue;
        fees[field] = normalizeFee(field, fees[field], card.name);
    }

    const waiver = card.feesAndCharges.annualFeeWaiver ?? extractWaiver(fees.annual, card.name);

    const benefits = normalizeCategories(card.benefits, card.name, 'benefit')?.map((b) =>
        withDiscountType(withAccrualBasis(b as Benefit, card.name), card.name),
    );

    return orderKeys({
        ...card,
        benefits,
        perks: normalizeCategories(card.perks, card.name, 'perk'),
        feesAndCharges: { ...fees, ...(waiver ? { annualFeeWaiver: waiver } : {}) },
        status: card.status ?? 'published',
    } as Card);
}

let filesTouched = 0;

for (const file of new Set(Object.values(BANK_FILES))) {
    const filePath = path.join(cardsDir, file);
    if (!fs.existsSync(filePath)) continue;

    const original = fs.readFileSync(filePath, 'utf-8');
    const cards = JSON.parse(original) as Card[];
    const normalized = cards.map(normalizeCard);
    // Drop keys whose value is undefined so they don't serialise oddly.
    const next = JSON.stringify(normalized, (_k, v) => (v === undefined ? undefined : v), 2) + '\n';

    if (next !== original) {
        filesTouched++;
        if (!dryRun) fs.writeFileSync(filePath, next, 'utf-8');
    }
}

console.log(`\n${dryRun ? 'DRY RUN — ' : ''}normalize-cards`);
console.log(`  files ${dryRun ? 'that would change' : 'rewritten'}: ${filesTouched}`);
console.log(`  changes: ${changes.length}`);
for (const line of changes) console.log(`    • ${line}`);

if (problems.length) {
    console.log(`\n  ⚠ ${problems.length} item(s) need a human:`);
    for (const line of problems) console.log(`    ✗ ${line}`);
}
console.log();
process.exit(0);
