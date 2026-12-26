#!/usr/bin/env tsx
/**
 * Add Card — Given one or more credit card page URLs, scrapes the page,
 * extracts structured data via Gemini AI, and adds the card to the appropriate
 * bank JSON file.
 *
 * Usage:
 *   npx tsx scripts/add-card.ts <url1> [url2] [url3] ...
 *   npm run add:card -- <url>
 *
 * Examples:
 *   npx tsx scripts/add-card.ts https://www.hdfcbank.com/personal/pay/cards/credit-cards/regalia-credit-card
 *   npx tsx scripts/add-card.ts https://www.axisbank.com/retail/cards/credit-card/ace-credit-card https://www.icicibank.com/personal-banking/cards/credit-card/coral
 *
 * Env:
 *   GEMINI_API_KEY  — required
 */

import fs from 'node:fs';
import path from 'node:path';
import { chromium, type Browser } from 'playwright';
import { GoogleGenerativeAI } from '@google/generative-ai';
import {
    GEMINI_MODEL,
    SCRAPE_DELAY_MS,
    CARDS_DIR,
    BANK_FILES,
    BANK_URL_PATTERNS,
    retryWithBackoff,
} from './scrape-config.js';
import {
    CARD_JSON_SHAPE,
    EXTRACTION_RULES,
    fetchPageText,
    schemaIssues,
    type CardJson,
} from './extraction-prompt';

// ── Helpers ────────────────────────────────────────────────────────────────────

const ROOT = path.resolve(import.meta.dirname, '..');
const cardsDir = path.join(ROOT, CARDS_DIR);
const today = new Date().toISOString().slice(0, 10);

function detectBank(url: string): { slug: string; bankName: string } | null {
    for (const [pattern, slug, bankName] of BANK_URL_PATTERNS) {
        if (pattern.test(url)) return { slug, bankName };
    }
    return null;
}

function readBankCards(bankSlug: string): CardJson[] {
    const file = BANK_FILES[bankSlug];
    if (!file) return [];
    const filePath = path.join(cardsDir, file);
    if (!fs.existsSync(filePath)) return [];
    return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
}

function writeBankCards(bankSlug: string, cards: CardJson[]) {
    const file = BANK_FILES[bankSlug];
    if (!file) {
        // Create a new file for unknown banks
        const newFile = `${bankSlug}.json`;
        BANK_FILES[bankSlug] = newFile;
    }
    const filePath = path.join(cardsDir, BANK_FILES[bankSlug]);
    fs.writeFileSync(filePath, JSON.stringify(cards, null, 2) + '\n', 'utf-8');
}

function sleep(ms: number) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

// ── AI extraction ──────────────────────────────────────────────────────────────

interface PageData {
    url: string;
    bankName: string;
    text: string;
}

function buildBatchPrompt(pages: PageData[]): string {
    return `You are a credit card data extraction assistant.

Given the text contents of multiple bank credit card pages, extract the card details for each page.
Return a valid JSON **array** of objects, one per page, where each object has the exact structure below.

REQUIRED JSON structure for each card:
[
  ${CARD_JSON_SHAPE}
]

${EXTRACTION_RULES}
- bankName and link come from the URL/Bank metadata given with each page.

PAGE TEXTS TO EXTRACT:
${pages.map((p, i) => `--- PAGE ${i + 1} ---
URL: ${p.url}
Bank: ${p.bankName}
TEXT:
${p.text}`).join('\n\n')}`;
}

async function extractCardsBatch(
    genAI: GoogleGenerativeAI,
    pages: PageData[],
    isMock: boolean
): Promise<CardJson[]> {
    if (pages.length === 0) return [];

    if (isMock) {
        console.log(`  🤖 MOCK MODE: Faking extraction for ${pages.length} cards...`);
        await sleep(1000); // simulate API delay
        return pages.map(p => ({
            name: `${p.bankName} Mock Card ${Math.floor(Math.random() * 1000)}`,
            bankName: p.bankName,
            cardType: 'regular',
            description: 'This is a mock card for testing batching logic.',
            benefits: [
                { category: 'General', type: 'cashback', value: 1.5, description: 'Mock cashback' }
            ],
            perks: [
                { category: 'Travel', title: 'Mock Lounge Access', description: 'Access to mock lounges' }
            ],
            feesAndCharges: {
                annual: { value: 500, type: 'fixed' },
                joining: { value: null, type: 'fixed' },
                cashWithdrawal: { value: 2.5, type: 'percentage' },
                forex: { value: 3.5, type: 'percentage' }
            },
            link: p.url,
            updatedAt: today,
            dataSource: 'scraped'
        }));
    }

    const model = genAI.getGenerativeModel({
        model: GEMINI_MODEL,
        generationConfig: { responseMimeType: 'application/json' },
    });
    const prompt = buildBatchPrompt(pages);

    const result = await retryWithBackoff(
        () => model.generateContent(prompt),
        `AI batch extraction for ${pages.length} cards`,
    );
    const text = result.response.text();

    let parsed: CardJson[];
    try {
        parsed = JSON.parse(text);
        if (!Array.isArray(parsed)) throw new Error('not an array');
    } catch {
        console.error('  ✗ Failed to parse AI JSON response');
        console.error('Response was:', text.substring(0, 500) + '...');
        return [];
    }

    // Pair by link; position only when the counts line up, so an extra or
    // missing item can't hand one page's data to another.
    const used = new Set<PageData>();
    const cards: CardJson[] = [];
    parsed.forEach((card, i) => {
        const reqPage =
            pages.find((p) => p.url === card?.link) ??
            (parsed.length === pages.length ? pages[i] : undefined);
        if (!reqPage || used.has(reqPage)) {
            console.error(`  ✗ AI returned a card matching no requested page ("${card?.name}"), dropped`);
            return;
        }
        used.add(reqPage);
        card.link = reqPage.url;
        card.bankName = reqPage.bankName;
        card.updatedAt = today;
        card.dataSource = 'scraped';
        cards.push(card);
    });
    return cards;
}

// ── Main ───────────────────────────────────────────────────────────────────────

async function main() {
    const args = process.argv.slice(2);
    const urls = args.filter((arg) => arg.startsWith('http'));
    const isMock = args.includes('--mock');

    if (urls.length === 0) {
        console.error('Usage: npx tsx scripts/add-card.ts <url1> [url2] ... [--mock]');
        console.error('Example: npx tsx scripts/add-card.ts https://www.hdfcbank.com/personal/pay/cards/credit-cards/regalia-credit-card');
        process.exit(1);
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey && !isMock) {
        console.error('Error: GEMINI_API_KEY environment variable is required unless --mock is used.');
        console.error('Set it in .env or run: GEMINI_API_KEY=<key> npx tsx scripts/add-card.ts <url>');
        process.exit(1);
    }

    const genAI = new GoogleGenerativeAI(apiKey || 'MOCK_KEY');

    console.log(`\n🆕 Add Card — ${urls.length} URL(s) ${isMock ? '(MOCK MODE)' : ''}`);
    console.log(`   Date: ${today}\n`);

    let added = 0;
    let skipped = 0;
    let failed = 0;

    // 1. Fetch pages sequentially to avoid overloading domains
    const validPages: PageData[] = [];
    const browser: Browser = await chromium.launch({ headless: true });

    for (const url of urls) {
        console.log(`\n🔗 Checking: ${url}`);
        const bank = detectBank(url);
        if (!bank) {
            console.error('  ✗ Could not detect bank from URL. Skipped.');
            failed++;
            continue;
        }

        const existingCards = readBankCards(bank.slug);
        const alreadyExists = existingCards.some(
            (c) => c.link === url || c.link.replace(/\/$/, '') === url.replace(/\/$/, ''),
        );
        if (alreadyExists) {
            console.log('  ⏭ Card with this URL already exists, skipping');
            skipped++;
            continue;
        }

        console.log(`  🏦 Detected: ${bank.bankName}`);
        console.log('  📄 Fetching page content...');
        try {
            const pageText = await fetchPageText(browser, url);
            if (pageText.length < 200) {
                console.error('  ✗ Page text too short — page may require JS or may be blocked');
                failed++;
                continue;
            }
            console.log(`     Got ${pageText.length} chars`);
            validPages.push({ url, bankName: bank.bankName, text: pageText });
        } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            console.error(`  ✗ Failed to fetch page: ${msg}`);
            failed++;
        }

        // Wait between pages to not trigger bot detection
        if (urls.indexOf(url) < urls.length - 1) {
            await sleep(SCRAPE_DELAY_MS);
        }
    }
    await browser.close();

    if (validPages.length === 0) {
        console.log('\n❌ No valid pages to extract info from.');
        process.exit(0);
    }

    // 2. Extract using Gemini in a single batched prompt
    console.log(`\n🤖 Extracting data for ${validPages.length} valid pages via Gemini...`);
    const extractedCards = await extractCardsBatch(genAI, validPages, isMock);

    if (extractedCards.length === 0) {
        console.log('❌ Failed to extract any card details.');
    } else {
        // 3. Save to appropriate files
        for (const card of extractedCards) {
            if (!card?.name) continue;

            const bank = detectBank(card.link);
            if (!bank) continue;

            const issues = schemaIssues(card);
            if (issues.length > 0) {
                console.error(`\n  ✗ ${card.name}: failed card schema, not added: ${issues.join('; ')}`);
                failed++;
                continue;
            }

            const existingCards = readBankCards(bank.slug);
            if (existingCards.some((c) => c.name.toLowerCase() === card.name.toLowerCase())) {
                console.log(`\n  ⏭ ${card.name} already exists in ${BANK_FILES[bank.slug]}, skipping`);
                skipped++;
                continue;
            }
            existingCards.push(card);
            writeBankCards(bank.slug, existingCards);

            console.log(`\n  ✅ Added: ${card.name}`);
            console.log(`     Type: ${card.cardType}`);
            console.log(`     Bank File: ${BANK_FILES[bank.slug]}`);
            if (card.feesAndCharges?.annual) console.log(`     Annual fee: ${card.feesAndCharges.annual.value ?? 'not stated'}`);
            if (card.benefits?.length) console.log(`     Benefits: ${card.benefits.map((b) => `${b.category} ${typeof b.value === 'number' ? b.value : 0}%`).join(', ')}`);
            added++;
        }
    }

    // Summary
    console.log('\n' + '═'.repeat(50));
    console.log(`📊 Done: ${added} added, ${skipped} skipped, ${failed} failed`);
    console.log('═'.repeat(50));

    if (added > 0) {
        console.log('\n💡 Next steps:');
        console.log('   1. Review the JSON file(s) for accuracy');
        console.log('   2. Commit and push: git add . && git commit -m "Add new cards"');
    }
}

main().catch((err) => {
    console.error('Fatal error:', err);
    process.exit(1);
});
