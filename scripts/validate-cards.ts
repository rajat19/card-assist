#!/usr/bin/env tsx
/**
 * Data gate for the card JSON files. Runs in CI so a bad scrape fails the build
 * instead of shipping wrong numbers.
 *
 *   npm run validate:cards
 *
 * Errors (exit 1):
 *   • schema violations (unknown bank/category/benefit type, bad URL, …)
 *   • a published card with no benefits
 *   • duplicate card names
 *   • an effective reward rate above IMPLAUSIBLE_RATE_PCT — the signature of a
 *     unit mix-up such as "20% cashback" written for "20 points per ₹100"
 *
 * Warnings (exit 0):
 *   • stale data, unlisted fees, missing caps
 */

import fs from 'node:fs';
import path from 'node:path';
import { BANK_FILES, CARDS_DIR } from './scrape-config.js';
import { cardSchema, parseCards } from '../src/lib/cardSchema';
import {
    IMPLAUSIBLE_RATE_PCT,
    effectiveRatePct,
    isEstimatedRate,
    ratedBenefits,
} from '../src/lib/rewardValue';
import { isKnownFee } from '../src/lib/fees';
import type { CreditCard } from '../src/types/creditcard';

const ROOT = path.resolve(import.meta.dirname, '..');
const cardsDir = path.join(ROOT, CARDS_DIR);
const STALE_AFTER_DAYS = 120;

const errors: string[] = [];
const warnings: string[] = [];

const raw: { file: string; record: unknown }[] = [];
for (const file of new Set(Object.values(BANK_FILES))) {
    const filePath = path.join(cardsDir, file);
    if (!fs.existsSync(filePath)) continue;
    let parsed: unknown;
    try {
        parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    } catch (err) {
        errors.push(`${file}: not valid JSON — ${err instanceof Error ? err.message : String(err)}`);
        continue;
    }
    if (!Array.isArray(parsed)) {
        errors.push(`${file}: expected a top-level array`);
        continue;
    }
    for (const record of parsed) raw.push({ file, record });
}

// ── Schema ────────────────────────────────────────────────────────────────────
for (const { file, record } of raw) {
    const result = cardSchema.safeParse(record);
    if (result.success) continue;
    const name =
        record && typeof record === 'object' && 'name' in record
            ? String((record as { name: unknown }).name)
            : '<unnamed>';
    for (const issue of result.error.issues) {
        errors.push(`${file} › ${name} › ${issue.path.join('.') || 'root'}: ${issue.message}`);
    }
}

// ── Cross-record checks ───────────────────────────────────────────────────────
const seen = new Map<string, string>();
for (const { file, record } of raw) {
    const name = (record as { name?: string })?.name;
    if (!name) continue;
    const key = name.trim().toLowerCase();
    const previous = seen.get(key);
    if (previous) errors.push(`Duplicate card name "${name}" in ${previous} and ${file}`);
    else seen.set(key, file);
}

// ── Reward maths sanity ───────────────────────────────────────────────────────
const { cards } = parseCards(raw.map((r) => r.record));
const stats = { published: cards.length, pending: raw.length - cards.length };

for (const card of cards as CreditCard[]) {
    for (const benefit of card.benefits) {
        const rate = effectiveRatePct(benefit, card);
        if (rate == null || rate <= IMPLAUSIBLE_RATE_PCT) continue;

        if (isEstimatedRate(benefit)) {
            // points/miles per ₹100 mistaken for a percentage — a data bug.
            errors.push(
                `${card.name} › ${benefit.category}: ${benefit.value} ${benefit.type} works out to ` +
                `${rate.toFixed(1)}% effective return (> ${IMPLAUSIBLE_RATE_PCT}%). ` +
                `Check the unit — is it a percentage or points per ₹100?`,
            );
        } else {
            // A stated 25% partner discount is real but is not a return on all
            // spend in that category; without a cap it inflates net value.
            warnings.push(
                `${card.name} › ${benefit.category}: ${benefit.value}% ${benefit.type} is above ` +
                `${IMPLAUSIBLE_RATE_PCT}% — record capPerMonthInr/conditions so estimates stay honest`,
            );
        }
    }

    if (ratedBenefits(card).length === 0) {
        warnings.push(`${card.name}: no benefit yields a comparable rate — it cannot be ranked`);
    }
    if (!isKnownFee(card.feesAndCharges.annual)) {
        warnings.push(`${card.name}: annual fee not listed`);
    }
    if (card.updatedAt) {
        const ageDays = Math.floor((Date.now() - Date.parse(card.updatedAt)) / 86_400_000);
        if (ageDays > STALE_AFTER_DAYS) {
            warnings.push(`${card.name}: data is ${ageDays} days old (last scraped ${card.updatedAt})`);
        }
    } else {
        warnings.push(`${card.name}: no updatedAt stamp`);
    }
    const uncapped = card.benefits.filter(
        (b) => b.capPerMonthInr == null && b.capPerYearInr == null,
    ).length;
    if (uncapped === card.benefits.length && card.benefits.length > 0) {
        warnings.push(`${card.name}: no reward caps recorded — net-value estimates may be optimistic`);
    }
}

// ── Report ────────────────────────────────────────────────────────────────────
console.log(`\nvalidate:cards — ${stats.published} published, ${stats.pending} pending\n`);

if (warnings.length) {
    console.log(`⚠ ${warnings.length} warning(s):`);
    for (const w of warnings) console.log(`   · ${w}`);
    console.log();
}

if (errors.length) {
    console.error(`✗ ${errors.length} error(s):`);
    for (const e of errors) console.error(`   ✗ ${e}`);
    console.error('\nFix the data files (or the alias/canonical lists) and re-run.\n');
    process.exit(1);
}

console.log('✓ all card data valid\n');
