/**
 * Everything that decides what Gemini sees and what we accept back, shared by
 * scrape-cards.ts and add-card.ts so the two can't drift apart again: the card
 * JSON shape, the extraction rules, page fetching and excerpting, and the
 * schema check before a card is written.
 */

import type { Browser } from 'playwright';
import { PAGE_TIMEOUT_MS } from './scrape-config.js';
import { CATEGORIES } from '../src/lib/categories';
import { cardSchema } from '../src/lib/cardSchema';

// ── Types ──────────────────────────────────────────────────────────────────────

export interface FeeJson {
    /** null = the page does not state this fee. Never guess 0. */
    value: number | null;
    type: string;
    description?: string;
}

export interface CardJson {
    name: string;
    bankName: string;
    cardType: string;
    description?: string;
    networks?: string[];
    benefits: {
        category: string;
        type: string;
        value: number;
        perInr?: number;
        description?: string;
        conditions?: string;
        capPerMonthInr?: number | null;
        capPerYearInr?: number | null;
        minTxnInr?: number | null;
    }[];
    perks?: {
        category: string;
        title: string;
        description?: string;
    }[];
    feesAndCharges: {
        annual: FeeJson;
        joining: FeeJson;
        cashWithdrawal: FeeJson;
        forex: FeeJson;
        fuelTransaction?: FeeJson;
        annualFeeWaiver?: { minAnnualSpendInr: number | null; description?: string };
        [key: string]: unknown;
    };
    lounge?: {
        domestic?: { quantity: number; precondition: string };
        international?: { quantity: number; precondition: string };
    };
    link: string;
    updatedAt?: string;
    dataSource?: 'manual' | 'scraped' | 'open-data';
    /** Provenance written by scripts/import-open-data.ts; the scraper leaves it alone. */
    openData?: { placeholderLink?: boolean; [key: string]: unknown };
    status?: 'published' | 'pending';
}

// ── Prompt ─────────────────────────────────────────────────────────────────────

export const CARD_JSON_SHAPE = `{
    "name": "Full Official Card Name",
    "bankName": "Bank Name",
    "cardType": "premium" | "regular" | "entry" | "cobrand",
    "description": "One-line description",
    "networks": ["Visa" | "Mastercard" | "RuPay" | "American Express" | "Diners Club"],
    "benefits": [
      {
        "category": <one of the allowed categories listed below>,
        "type": "cashback" | "reward_points" | "miles" | "discount" | "waiver" | "rebate" | "reimbursement" | "voucher" | "fixed",
        "value": <number: percent for cashback/discount, or the points/miles the page quotes for reward_points/miles>,
        "perInr": <number: rupees the accrual is quoted per — 100 for "2 points per ₹100", 200 for "12 points per ₹200". Omit for cashback.>,
        "description": "Optional detail",
        "conditions": "Eligibility/exclusions in the page's own words, if stated",
        "capPerMonthInr": <number or null: monthly ceiling on the reward in ₹>,
        "capPerYearInr": <number or null: yearly ceiling on the reward in ₹>,
        "minTxnInr": <number or null: minimum transaction value to qualify>
      }
    ],
    "perks": [
      {
        "category": <one of the allowed categories listed below>,
        "title": "Short title (e.g. Priority Pass Lounge Access, BookMyShow BOGO)",
        "description": "Full description of the perk"
      }
    ],
    "feesAndCharges": {
      "annual": { "value": <number or null>, "type": "fixed" | "percentage", "description": "optional" },
      "joining": { "value": <number or null>, "type": "fixed" | "percentage", "description": "optional" },
      "cashWithdrawal": { "value": <number or null>, "type": "fixed" | "percentage", "description": "optional" },
      "forex": { "value": <number or null>, "type": "fixed" | "percentage", "description": "optional" },
      "fuelTransaction": { "value": <number or null>, "type": "fixed" | "percentage", "description": "optional" },
      "annualFeeWaiver": { "minAnnualSpendInr": <number or null>, "description": "waiver terms as stated" }
    },
    "lounge": {
      "domestic": { "quantity": <visits per year>, "precondition": "e.g. 4 per quarter on ₹50,000 spend" },
      "international": { "quantity": <visits per year>, "precondition": "..." }
    },
    "link": "URL"
  }`;

export const EXTRACTION_RULES = `ALLOWED CATEGORIES (use these exact strings, nothing else):
${CATEGORIES.join(', ')}

RULES:
- Return ONLY a valid JSON array of objects, no markdown fences, no extra text.
- NEVER GUESS A FEE. If the page does not state a charge, use null — do NOT use 0.
  0 is a factual claim that the charge is nil (e.g. "Lifetime Free", "zero forex markup");
  null means "not published". Getting this wrong tells users a card is free when it isn't.
- Never invent a benefit the page does not state (no default "General" rate).
- For fees, the value should be the numeric amount (e.g. 500 for ₹500, or 3.5 for 3.5%).
- Convert Indian number words in caps and waivers: "₹3 lakh" → 300000, "₹25 lakhs" → 2500000.
- Do NOT rescale accruals yourself: report the number the page shows and set
  "perInr" to the basis it uses. Axis often quotes per ₹200.
- cardType should be one of: premium, regular, entry, cobrand. Use "cobrand" for
  partner-branded cards (airline, retailer, fuel, hotel).
- Keep the bankName and link exactly as provided in the input.
- Omit "lounge" entirely if the page says nothing about lounge access.
- Page text may be an excerpt: sections around fees, charges and rewards, joined with "…".
- BENEFITS vs PERKS — this is critical:
  - "benefits" = EARNING RATES only. Things with a percentage or multiplier: cashback %, reward points per ₹100, miles per ₹100, discount %.
    Examples: "5% cashback on Amazon", "2 RP per ₹100 on dining", "1% fuel surcharge waiver"
    The "value" field must be the rate/percentage (e.g. 5 for 5%, 2 for 2x).
  - "perks" = FEATURES and PRIVILEGES. Things you GET, not rates you EARN:
    Examples: "Complimentary lounge access", "Priority Pass membership", "₹5000 welcome voucher",
    "BookMyShow BOGO", "Golf rounds", "Insurance cover", "Concierge service", "Membership (Swiggy One, EazyDiner)"
    The "title" should be a concise phrase (under 50 chars). Use "description" for the full detail.
  - If unsure, ask: "Does this have a meaningful percentage/rate?" → benefit. "Is this a feature you receive?" → perk.`;

// ── Page text ──────────────────────────────────────────────────────────────────

/** Characters of page text sent per card (~4k tokens). */
export const PAGE_TEXT_BUDGET = 15_000;

/** Bot-protection interstitials: no card data, so the model would return nulls. */
const CHALLENGE_RE = /radware|perfdrive|captcha|access denied|request unsuccessful|just a moment|attention required|verify you are (a )?human/i;

export function isBotChallenge(title: string, text: string): boolean {
    // Only the top of the page: a real card page can mention "captcha" in an apply form further down.
    return CHALLENGE_RE.test(title) || CHALLENGE_RE.test(text.slice(0, 2000));
}

// Fee tables sit 26k–59k chars into Axis/HDFC/IDFC pages, behind nav and marketing
// copy, so a head-of-page slice loses them. Fees are searched first so they win the budget.
const FEE_RE = /\b(annual|joining|renewal|membership) fees?\b|fees? (and|&) charges|schedule of charges|finance charges?|late payment|cash (advance|withdrawal)|forex|mark-?up|fee waiver|waived?\b/gi;
const REWARD_RE = /reward points?|cash ?back|\bmiles\b|\bper ₹|\blounge|\bcapped\b|maximum of|milestone|accelerated/gi;
const HEAD_CHARS = 2_000;
const BEFORE = 300;
const AFTER = 1_200;

/**
 * Fit page text to `budget` by keeping the head (card name, intro) plus windows
 * around fee and reward keywords, in page order.
 */
export function excerptPageText(text: string, budget = PAGE_TEXT_BUDGET): { text: string; truncated: boolean } {
    if (text.length <= budget) return { text, truncated: false };

    const ranges: [number, number][] = [[0, HEAD_CHARS]];
    // ponytail: overlap is counted twice, so the budget is a little under-used; fine at this size.
    let used = HEAD_CHARS;
    for (const re of [FEE_RE, REWARD_RE]) {
        for (const m of text.matchAll(re)) {
            if (used >= budget) break;
            const at = m.index ?? 0;
            if (ranges.some(([s, e]) => at >= s && at < e)) continue;
            const start = Math.max(0, at - BEFORE);
            const end = Math.min(text.length, at + AFTER, start + budget - used);
            ranges.push([start, end]);
            used += end - start;
        }
    }

    ranges.sort((a, b) => a[0] - b[0]);
    const merged: [number, number][] = [];
    for (const [s, e] of ranges) {
        const last = merged[merged.length - 1];
        if (last && s <= last[1]) last[1] = Math.max(last[1], e);
        else merged.push([s, e]);
    }
    return { text: merged.map(([s, e]) => text.slice(s, e)).join('\n…\n'), truncated: true };
}

/** Rendered page text, excerpted to the budget. Throws on HTTP errors and bot challenges. */
export async function fetchPageText(browser: Browser, url: string): Promise<string> {
    const page = await browser.newPage();
    try {
        const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: PAGE_TIMEOUT_MS });
        if (response && !response.ok()) throw new Error(`HTTP ${response.status()}`);
        // Wait a bit for JS-rendered content
        await page.waitForTimeout(3000);
        const text = await page.evaluate(() => {
            // Site chrome repeats on every page and pushes the fee table further down.
            document
                .querySelectorAll('script, style, noscript, svg, iframe, header, nav, footer')
                .forEach((el) => el.remove());
            return document.body?.innerText ?? '';
        });
        if (isBotChallenge(await page.title(), text) || /perfdrive\./i.test(page.url())) {
            throw new Error('bot challenge page, not card content');
        }
        const excerpt = excerptPageText(text);
        if (excerpt.truncated) {
            console.log(`       ✂ ${text.length} chars → ${excerpt.text.length} (kept fee/reward sections)`);
        }
        return excerpt.text;
    } finally {
        await page.close();
    }
}

// ── Validation ─────────────────────────────────────────────────────────────────

/** Schema problems that would fail `validate:cards`; empty when the card is fine. */
export function schemaIssues(card: unknown): string[] {
    const result = cardSchema.safeParse(card);
    return result.success
        ? []
        : result.error.issues.map((i) => `${i.path.join('.') || 'root'}: ${i.message}`);
}
