#!/usr/bin/env tsx
/**
 * Card Scraper — Fetches bank credit card pages, extracts structured data via
 * Gemini AI, and updates per-bank JSON files.
 *
 * Usage:
 *   npx tsx scripts/scrape-cards.ts                  # scrape all banks
 *   npx tsx scripts/scrape-cards.ts --bank=axis      # scrape one bank
 *   npx tsx scripts/scrape-cards.ts --dry-run        # print diff, don't write
 *
 * Env:
 *   GEMINI_API_KEY  — required
 */

import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { GoogleGenerativeAI } from '@google/generative-ai';
import {
    GEMINI_MODEL,
    SCRAPE_DELAY_MS,
    SUSPICIOUS_CHANGE_FACTOR,
    CARDS_DIR,
    BANK_FILES,
    BATCH_SIZE,
    retryWithBackoff,
} from './scrape-config.js';
import {
    CARD_JSON_SHAPE,
    EXTRACTION_RULES,
    fetchPageText,
    schemaIssues,
    type CardJson,
} from './extraction-prompt';

// ── Types ──────────────────────────────────────────────────────────────────────

interface DiffEntry {
    cardName: string;
    field: string;
    oldValue: unknown;
    newValue: unknown;
}

interface RejectionEntry {
    cardName: string;
    reason: string;
    field?: string;
    oldValue?: unknown;
    newValue?: unknown;
}

// ── CLI parsing ────────────────────────────────────────────────────────────────

function parseArgs() {
    const args = process.argv.slice(2);
    let bankFilter: string | undefined;
    let dryRun = false;
    let mock = false;
    let pendingOnly = false;
    let limit = Number.POSITIVE_INFINITY;

    for (const arg of args) {
        if (arg.startsWith('--bank=')) bankFilter = arg.split('=')[1];
        if (arg === '--dry-run') dryRun = true;
        if (arg === '--mock') mock = true;
        // Only enrich stubs added by discover-cards.ts — useful for working
        // through a large discovery backlog without re-scraping known cards.
        if (arg === '--pending-only') pendingOnly = true;
        if (arg.startsWith('--limit=')) limit = Number(arg.split('=')[1]) || Number.POSITIVE_INFINITY;
    }

    return { bankFilter, dryRun, mock, pendingOnly, limit };
}

// ── Helpers ────────────────────────────────────────────────────────────────────

const ROOT = path.resolve(import.meta.dirname, '..');
const cardsDir = path.join(ROOT, CARDS_DIR);
const today = new Date().toISOString().slice(0, 10);

function readBankCards(bankSlug: string): CardJson[] {
    const file = BANK_FILES[bankSlug];
    if (!file) throw new Error(`Unknown bank slug: ${bankSlug}`);
    const filePath = path.join(cardsDir, file);
    if (!fs.existsSync(filePath)) return [];
    return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
}

function writeBankCards(bankSlug: string, cards: CardJson[]) {
    const file = BANK_FILES[bankSlug];
    if (!file) throw new Error(`Unknown bank slug: ${bankSlug}`);
    const filePath = path.join(cardsDir, file);
    fs.writeFileSync(filePath, JSON.stringify(cards, null, 2) + '\n', 'utf-8');
}

function sleep(ms: number) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

// ── AI extraction ──────────────────────────────────────────────────────────────

interface PageData {
    cardInfo: CardJson;
    pageText: string;
}

function buildBatchExtractionPrompt(pages: PageData[]): string {
    return `You are a credit card data extraction assistant.

Given the text contents of multiple bank credit card pages, extract or update the details for each card.
Return a valid JSON **array** of objects, where each object has the exact structure below.
There should be exactly ${pages.length} items in the array, one for each card provided in the input.

REQUIRED JSON structure for each card:
[
  ${CARD_JSON_SHAPE}
]

${EXTRACTION_RULES}
- If a non-fee value is not found on the page, reuse the existing value from the current data below.

CURRENT CARD DATA & PAGE TEXTS (Input):
${pages.map((p, i) => `--- CARD ${i + 1}: ${p.cardInfo.name} ---
CURRENT DATA (fallback):
${JSON.stringify(p.cardInfo, null, 2)}
PAGE TEXT:
${p.pageText}`).join('\n\n')}`;
}

const normName = (name: unknown) => String(name ?? '').toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * Pair model output with its input by link, then by name, never by position:
 * a missing, extra or reordered item would otherwise give a card another
 * card's data. Inputs with no (valid) match are absent from the map.
 */
function matchResults(pages: PageData[], parsed: CardJson[]): Map<CardJson, CardJson> {
    const results = new Map<CardJson, CardJson>();
    for (const card of parsed) {
        const page =
            pages.find((p) => p.cardInfo.link === card?.link) ??
            pages.find((p) => normName(p.cardInfo.name) === normName(card?.name));
        if (!page) {
            console.error(`     ✗ AI returned a card matching no input ("${card?.name}"), dropped`);
            continue;
        }
        if (results.has(page.cardInfo)) continue; // duplicate: keep the first
        if (!card.name || !card.benefits || !card.feesAndCharges) {
            console.error(`     ✗ AI response missing required fields for "${page.cardInfo.name}"`);
            continue;
        }
        results.set(page.cardInfo, card);
    }
    return results;
}

async function extractCardsBatchData(
    genAI: GoogleGenerativeAI,
    pages: PageData[],
    isMock: boolean
): Promise<Map<CardJson, CardJson>> {
    if (pages.length === 0) return new Map();

    if (isMock) {
        console.log(`     🤖 MOCK MODE: Faking extraction for ${pages.length} cards...`);
        await sleep(1000); // simulate API delay
        // Reversed so the mock also exercises name/link matching.
        return matchResults(pages, pages.map(p => ({
            ...p.cardInfo,
            description: p.cardInfo.description || 'Mock updated description',
            benefits: p.cardInfo.benefits?.length ? p.cardInfo.benefits : [{ category: 'General', type: 'cashback', value: 1 }],
            perks: p.cardInfo.perks?.length ? p.cardInfo.perks : [{ category: 'Travel', title: 'Mock Lounge Access' }]
        })).reverse());
    }

    const model = genAI.getGenerativeModel({
        model: GEMINI_MODEL,
        // JSON mode: no regex fishing for the array in prose.
        generationConfig: { responseMimeType: 'application/json' },
    });
    const prompt = buildBatchExtractionPrompt(pages);

    const result = await retryWithBackoff(
        () => model.generateContent(prompt),
        `AI batch extraction for ${pages.length} cards`,
    );
    const text = result.response.text();

    try {
        const parsed = JSON.parse(text);
        if (!Array.isArray(parsed)) throw new Error('not an array');
        return matchResults(pages, parsed as CardJson[]);
    } catch {
        console.error('     ✗ Failed to parse AI JSON for batch');
        console.error('     Response was:', text.substring(0, 300) + '...');
        return new Map();
    }
}

// ── Diff & validation ──────────────────────────────────────────────────────────

function diffCards(oldCard: CardJson, newCard: CardJson): { diffs: DiffEntry[]; rejections: RejectionEntry[] } {
    const diffs: DiffEntry[] = [];
    const rejections: RejectionEntry[] = [];

    // Compare simple fields
    for (const field of ['name', 'cardType', 'description'] as const) {
        if (field === 'name' && oldCard.status !== 'pending') continue; // pinned in applyValidChanges
        if (oldCard[field] !== newCard[field]) {
            diffs.push({ cardName: oldCard.name, field, oldValue: oldCard[field], newValue: newCard[field] });
        }
    }

    // Compare fees — check for suspicious changes
    const feeKeys = ['annual', 'joining', 'cashWithdrawal', 'forex', 'fuelTransaction'] as const;
    for (const key of feeKeys) {
        const oldVal = oldCard.feesAndCharges?.[key]?.value ?? null;
        const newVal = newCard.feesAndCharges?.[key]?.value ?? null;

        if (oldVal !== newVal) {
            const field = `feesAndCharges.${key}`;
            const entry = { cardName: oldCard.name, field, oldValue: oldVal, newValue: newVal };
            // A known fee going missing or to 0 is what a truncated page, a
            // challenge page or a lazy extraction looks like. Keep the old value;
            // a real change to "free" needs a manual edit.
            if (oldVal != null && (newVal == null || (oldVal > 0 && newVal === 0))) {
                rejections.push({
                    cardName: oldCard.name,
                    reason: `Known fee erased: ${field} changed from ${oldVal} to ${newVal}; keeping ${oldVal}`,
                    field,
                    oldValue: oldVal,
                    newValue: newVal,
                });
                continue;
            }
            // Check for suspicious jump
            if (oldVal != null && newVal != null && oldVal > 0 && newVal > 0) {
                const ratio = Math.max(newVal / oldVal, oldVal / newVal);
                if (ratio > SUSPICIOUS_CHANGE_FACTOR) {
                    rejections.push({
                        cardName: oldCard.name,
                        reason: `Suspicious fee change (${ratio.toFixed(1)}x): feesAndCharges.${key} changed from ${oldVal} to ${newVal}`,
                        field: `feesAndCharges.${key}`,
                        oldValue: oldVal,
                        newValue: newVal,
                    });
                    continue; // Don't include in diffs — rejected
                }
            }
            diffs.push(entry);
        }
    }

    // Compare benefits on every field that changes the computed value, so a
    // "per ₹100 → per ₹200" or cap correction counts as a change.
    const benefitKey = (b: CardJson['benefits'][number]) =>
        [b.category, b.type, b.value, b.perInr, b.capPerMonthInr, b.capPerYearInr, b.minTxnInr].join('|');
    const oldBenefitSummary = oldCard.benefits?.map(benefitKey).sort((a, b) => a.localeCompare(b)).join(',');
    const newBenefitSummary = newCard.benefits?.map(benefitKey).sort((a, b) => a.localeCompare(b)).join(',');
    if (oldBenefitSummary !== newBenefitSummary) {
        diffs.push({
            cardName: oldCard.name,
            field: 'benefits',
            oldValue: oldCard.benefits?.map((b) => `${b.category}: ${b.value}%`).join(', '),
            newValue: newCard.benefits?.map((b) => `${b.category}: ${b.value}%`).join(', '),
        });
    }

    const other = {
        perks: (c: CardJson) => c.perks?.map((p) => p.title).sort(),
        lounge: (c: CardJson) => c.lounge,
        networks: (c: CardJson) => c.networks?.slice().sort(),
        'feesAndCharges.annualFeeWaiver': (c: CardJson) => c.feesAndCharges?.annualFeeWaiver,
    };
    for (const [field, pick] of Object.entries(other)) {
        const oldValue = pick(oldCard);
        const newValue = pick(newCard);
        if (JSON.stringify(oldValue) !== JSON.stringify(newValue)) {
            diffs.push({ cardName: oldCard.name, field, oldValue, newValue });
        }
    }

    return { diffs, rejections };
}

function applyValidChanges(oldCard: CardJson, newCard: CardJson, rejections: RejectionEntry[]): CardJson {
    const rejectedFields = new Set(rejections.map((r) => r.field).filter(Boolean));
    const merged = { ...newCard };

    // Restore rejected fee fields from old data
    for (const field of rejectedFields) {
        if (field?.startsWith('feesAndCharges.')) {
            const key = field.split('.')[1];
            (merged.feesAndCharges as Record<string, unknown>)[key] =
                (oldCard.feesAndCharges as Record<string, unknown>)[key];
        }
    }

    // Preserve link and bankName from old data (never override these). Name too,
    // once the card is published; a discovered stub's slug-derived name may be fixed.
    if (oldCard.status !== 'pending') merged.name = oldCard.name;
    merged.link = oldCard.link;
    merged.bankName = oldCard.bankName;
    merged.updatedAt = today;
    merged.dataSource = 'scraped';
    // A discovered stub becomes visible in the app only once it has real
    // benefit data; without any, it stays pending and hidden.
    merged.status = merged.benefits?.length ? 'published' : 'pending';

    return merged;
}

// ── Main ───────────────────────────────────────────────────────────────────────

async function main() {
    const { bankFilter, dryRun, mock, pendingOnly, limit } = parseArgs();

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey && !mock) {
        console.error('Error: GEMINI_API_KEY environment variable is required unless --mock is used.');
        process.exit(1);
    }

    const genAI = new GoogleGenerativeAI(apiKey || 'MOCK_KEY');

    // Determine which banks to scrape
    const banksToScrape = bankFilter
        ? [bankFilter]
        : Object.keys(BANK_FILES);

    // Validate bank filter
    for (const bank of banksToScrape) {
        if (!BANK_FILES[bank]) {
            console.error(`Error: Unknown bank "${bank}". Available: ${Object.keys(BANK_FILES).join(', ')}`);
            process.exit(1);
        }
    }

    console.log(`\n🔍 Card Scraper — ${dryRun ? 'DRY RUN' : 'LIVE'}`);
    console.log(`   Banks: ${banksToScrape.join(', ')}`);
    console.log(`   Date: ${today}\n`);

    // Launch browser
    const browser = await chromium.launch({ headless: true });

    const allDiffs: DiffEntry[] = [];
    const allRejections: RejectionEntry[] = [];
    let cardsProcessed = 0;
    let cardsUpdated = 0;
    let cardsFailed = 0;
    let quotaExhausted = false;

    try {
        for (const bankSlug of banksToScrape) {
            if (quotaExhausted) break;
            const cards = readBankCards(bankSlug);
            if (cards.length === 0) {
                console.log(`⏭  ${bankSlug}: no cards found, skipping`);
                continue;
            }

            // Cards excluded by --pending-only / --limit pass through untouched.
            // Imported open-data cards whose link is only the bank's card index have no page to scrape.
            const selected = cards.filter(
                (c) => !c.openData?.placeholderLink && (!pendingOnly || c.status === 'pending'),
            );
            const targets = new Set(selected.slice(0, limit));
            const skipped = cards.filter((c) => !targets.has(c));

            if (targets.size === 0) {
                console.log(`⏭  ${bankSlug}: nothing to scrape with the current filters`);
                continue;
            }

            console.log(
                `\n📦 ${bankSlug} (${targets.size} of ${cards.length} card${cards.length === 1 ? '' : 's'})`,
            );
            // Keyed by the original record so the file keeps its existing order.
            const results = new Map<CardJson, CardJson>();
            const queue = [...targets];

            const save = () => {
                if (!dryRun) writeBankCards(bankSlug, cards.map((c) => results.get(c) ?? c));
            };

            for (let i = 0; i < queue.length && !quotaExhausted; i += BATCH_SIZE) {
                const batchCards = queue.slice(i, i + BATCH_SIZE);
                console.log(`\n  --- Processing Batch ${i / BATCH_SIZE + 1} (${batchCards.length} cards) ---`);

                const validPages: PageData[] = [];
                for (const card of batchCards) {
                    cardsProcessed++;
                    console.log(`\n    🔗 ${card.name}`);
                    console.log(`       ${card.link}`);

                    try {
                        console.log('       Fetching page...');
                        const pageText = await fetchPageText(browser, card.link);
                        if (pageText.length < 200) {
                            console.log('       ⚠ Page text too short, skipping AI extraction');
                            results.set(card, card);
                            cardsFailed++;
                            continue;
                        }
                        console.log(`       Got ${pageText.length} chars of text`);
                        validPages.push({ cardInfo: card, pageText });
                    } catch (err) {
                        const errMsg = err instanceof Error ? err.message : String(err);
                        console.log(`       ✗ Error: ${errMsg}`);
                        results.set(card, card); // Keep existing
                        cardsFailed++;
                    }

                    if (batchCards.indexOf(card) < batchCards.length - 1) {
                        await sleep(SCRAPE_DELAY_MS);
                    }
                }

                if (validPages.length === 0) continue;

                console.log(`\n    🤖 Extracting data for ${validPages.length} active valid pages via Gemini...`);
                // One failed Gemini call costs this batch, not the whole bank.
                let extractedBatch = new Map<CardJson, CardJson>();
                try {
                    extractedBatch = await extractCardsBatchData(genAI, validPages, mock);
                } catch (err) {
                    console.log(`    ✗ Extraction error: ${err instanceof Error ? err.message : String(err)}`);
                    // retryWithBackoff already waited out 429s; another one means the quota is gone.
                    if ((err as { status?: number })?.status === 429) {
                        console.log('    ✗ Gemini quota exhausted, stopping the run after saving progress');
                        quotaExhausted = true;
                    }
                }

                // Diff & validate for each extracted card
                for (const { cardInfo: original } of validPages) {
                    const extracted = extractedBatch.get(original);
                    if (!extracted) {
                        console.log(`      ✗ No usable extraction for ${original.name}, keeping existing data`);
                        results.set(original, original);
                        cardsFailed++;
                        continue;
                    }

                    const { diffs, rejections } = diffCards(original, extracted);
                    allDiffs.push(...diffs);
                    allRejections.push(...rejections);

                    if (rejections.length > 0) {
                        console.log(`      ⚠ REJECTIONS FOR ${original.name}:`);
                        for (const r of rejections) {
                            console.log(`        ✗ ${r.reason}`);
                        }
                    }

                    if (diffs.length > 0) {
                        console.log(`      📝 Changes for ${original.name}:`);
                        for (const d of diffs) {
                            console.log(`        ${d.field}: ${JSON.stringify(d.oldValue)} → ${JSON.stringify(d.newValue)}`);
                        }
                        const merged = applyValidChanges(original, extracted, rejections);
                        const issues = schemaIssues(merged);
                        if (issues.length > 0) {
                            const reason = `Failed card schema, keeping existing data: ${issues.join('; ')}`;
                            console.log(`        ✗ ${reason}`);
                            allRejections.push({ cardName: original.name, reason });
                            results.set(original, original);
                            cardsFailed++;
                            continue;
                        }
                        results.set(original, merged);
                        cardsUpdated++;
                    } else {
                        console.log(`      ✓ No changes detected for ${original.name}`);
                        results.set(original, original);
                    }
                }
                // Written per batch so a later failure or crash can't discard this one.
                save();
            }

            if (!dryRun) console.log(`\n  ✓ Written ${bankSlug} JSON`);
        }
    } finally {
        await browser.close();
    }

    // ── Summary ────────────────────────────────────────────────────────────────

    console.log('\n' + '═'.repeat(60));
    console.log('📊 SCRAPE SUMMARY');
    console.log('═'.repeat(60));
    console.log(`  Cards processed: ${cardsProcessed}`);
    console.log(`  Cards updated:   ${cardsUpdated}`);
    console.log(`  Cards failed:    ${cardsFailed}`);
    console.log(`  Total changes:   ${allDiffs.length}`);
    console.log(`  Rejections:      ${allRejections.length}`);

    if (allRejections.length > 0) {
        console.log('\n⚠ REJECTED CHANGES:');
        for (const r of allRejections) {
            console.log(`  [${r.cardName}] ${r.reason}`);
        }
    }

    if (allDiffs.length > 0) {
        console.log('\n📝 ALL CHANGES:');
        for (const d of allDiffs) {
            console.log(`  [${d.cardName}] ${d.field}: ${JSON.stringify(d.oldValue)} → ${JSON.stringify(d.newValue)}`);
        }
    }

    if (dryRun) {
        console.log('\n🏁 Dry run complete — no files were modified.');
    } else {
        console.log(`\n🏁 Done.`);
    }

    // Set output for GitHub Actions
    const hasChanges = allDiffs.length > 0;
    if (process.env.GITHUB_OUTPUT) {
        fs.appendFileSync(process.env.GITHUB_OUTPUT, `cards_changed=${hasChanges}\n`);
        if (hasChanges) {
            const summary = allDiffs.map((d) => `- **${d.cardName}**: ${d.field} changed`).join('\n');
            // Multiline output for GitHub Actions
            fs.appendFileSync(process.env.GITHUB_OUTPUT, `change_summary<<EOF\n${summary}\nEOF\n`);
        }
    }

    process.exit(0);
}

main().catch((err) => {
    console.error('Fatal error:', err);
    process.exit(1);
});
