#!/usr/bin/env tsx
/**
 * Card discovery — reads each bank's own credit-card index page, finds card
 * detail links we don't have yet, and writes them as `status: "pending"` stubs.
 *
 * Pending stubs carry only facts taken off the page (name + URL). They are
 * excluded from the app until `scrape-cards.ts` fills in benefits and fees, so
 * discovery can never put unverified numbers in front of a user.
 *
 * Usage:
 *   npx tsx scripts/discover-cards.ts                   # all configured banks
 *   npx tsx scripts/discover-cards.ts --bank=hdfc
 *   npx tsx scripts/discover-cards.ts --dry-run
 *   npx tsx scripts/discover-cards.ts --limit=10        # cap new stubs per bank
 *
 * No API key needed — this step is plain HTML parsing, no LLM.
 */

import fs from 'node:fs';
import path from 'node:path';
import {
    BANK_FILES,
    BANK_URL_PATTERNS,
    CARDS_DIR,
    COMMON_LINK_EXCLUDES,
    DISCOVERY_SOURCES,
    PAGE_TIMEOUT_MS,
} from './scrape-config.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const cardsDir = path.join(ROOT, CARDS_DIR);
const today = new Date().toISOString().slice(0, 10);

/** Honest identity: robots.txt groups are matched against UA_TOKEN. */
const UA_TOKEN = 'card-assist-discovery';
const USER_AGENT = `${UA_TOKEN}/0.2 (read-only discovery of public credit-card pages)`;

/** Minimum gap between two requests to one host; robots.txt Crawl-delay can raise it. */
const MIN_HOST_GAP_MS = 2_000;

interface Args {
    bankFilter?: string;
    dryRun: boolean;
    limit: number;
    resetPending: boolean;
}

function parseArgs(): Args {
    let bankFilter: string | undefined;
    let dryRun = false;
    let resetPending = false;
    let limit = Number.POSITIVE_INFINITY;
    for (const arg of process.argv.slice(2)) {
        if (arg.startsWith('--bank=')) bankFilter = arg.split('=')[1];
        if (arg === '--dry-run') dryRun = true;
        // Pending stubs hold no curated data, so they can always be regenerated.
        // Use this after tightening the link filters.
        if (arg === '--reset-pending') resetPending = true;
        if (arg.startsWith('--limit=')) limit = Number(arg.split('=')[1]) || Number.POSITIVE_INFINITY;
    }
    return { bankFilter, dryRun, limit, resetPending };
}

interface Discovered {
    name: string;
    url: string;
}

const stripTags = (html: string) =>
    html
        .replace(/<[^>]*>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/&#\d+;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/\s+/g, ' ')
        .trim();

/** Turn "marriott-bonvoy-credit-card" into "Marriott Bonvoy Credit Card". */
function nameFromSlug(url: string): string {
    const slug = url.split('?')[0].replace(/\/$/, '').split('/').pop() ?? '';
    return slug
        .replace(/\.(html|page)$/i, '')
        .split('-')
        .filter(Boolean)
        .map((word) => (word.length <= 3 ? word.toUpperCase() : word[0].toUpperCase() + word.slice(1)))
        .join(' ');
}

/**
 * Anchor text often carries a tagline or stray template markup
 * ("AU Zaggle Credit Card Spend Anywhere. Earn Everywhere.", "--> Business -->").
 * Keep the leading clause only.
 */
function cleanAnchorText(raw: string): string {
    const text = raw
        .replace(/<!--[\s\S]*?-->/g, ' ')
        .replace(/--!?>|<!--/g, ' ')
        .split(/[.|•·—–]|\s{2,}/)[0]
        .replace(/\s+/g, ' ')
        .trim();
    // "Millennia Credit Card The Best CashBack Credit Card" → "Millennia Credit Card"
    const upToCardName = text.match(/^(.*?\bcredit card)\b/i);
    return upToCardName ? upToCardName[1] : text;
}

function looksLikeCardName(text: string): boolean {
    return (
        text.length >= 4 &&
        text.length <= 60 &&
        /card/i.test(text) &&
        // A bare "Credit Card"/"Credit Cards" is the listing label, not a product.
        !/^(credit cards?|cards?|all cards?)$/i.test(text) &&
        !/apply|know more|view|compare|calculator|login|guide|explore/i.test(text)
    );
}

/**
 * "Do we already have this card?" key: the final path slug, lowercased, without
 * .html/.page. Banks moved host *and* path (hdfcbank.com/personal/pay/cards/
 * credit-cards/x → hdfc.bank.in/credit-cards/x), so both are dropped. Keys are
 * only ever compared within one bank.
 */
function urlKey(url: string): string {
    let pathname: string;
    try {
        pathname = new URL(url).pathname;
    } catch {
        pathname = url.split('?')[0];
    }
    const slug = pathname.replace(/\/+$/, '').split('/').pop() ?? '';
    return slug.toLowerCase().replace(/\.(html|page)$/, '');
}

class HttpError extends Error {
    status: number;
    constructor(status: number) {
        super(`HTTP ${status}`);
        this.status = status;
    }
}

/** A 4xx is the server's answer (missing, or "no bots"); a browser must not retry it. */
const isClientError = (err: unknown) => err instanceof HttpError && err.status >= 400 && err.status < 500;

/** Error text including the cause, so TLS failures read as such and not as "fetch failed". */
function errorMessage(err: unknown): string {
    if (!(err instanceof Error)) return String(err);
    // First line only: Playwright appends a full browser log to launch errors.
    const message = err.message.split('\n')[0];
    const cause = err.cause as { code?: string; message?: string } | undefined;
    return cause ? `${message} (${cause.code ?? cause.message})` : message;
}

// ── Politeness: robots.txt + per-host spacing ─────────────────────────────────

interface Robots {
    rules: { allow: boolean; pattern: RegExp; length: number }[];
    crawlDelayMs: number;
    /** Set when robots.txt could not be read; RFC 9309 then means "assume full disallow". */
    unreachable?: string;
}

/** Minimal RFC 9309 parser: our group (or `*`), Allow/Disallow with `*` and `$`, Crawl-delay. */
function parseRobots(text: string): Robots {
    const groups: { agents: string[]; rules: Robots['rules']; delay?: number }[] = [];
    let current: (typeof groups)[number] | undefined;
    let lastWasAgent = false;
    for (const raw of text.split(/\r?\n/)) {
        const m = raw.replace(/#.*/, '').trim().match(/^([a-z-]+)\s*:\s*(.*)$/i);
        if (!m) continue;
        const key = m[1].toLowerCase();
        const value = m[2].trim();
        if (key === 'user-agent') {
            if (!lastWasAgent || !current) groups.push((current = { agents: [], rules: [] }));
            current.agents.push(value.toLowerCase());
            lastWasAgent = true;
            continue;
        }
        lastWasAgent = false;
        if (!current) continue;
        if ((key === 'allow' || key === 'disallow') && value) {
            const source = value
                .replace(/\$$/, '')
                .replace(/[.+?^{}()|[\]\\]/g, '\\$&')
                .replace(/\*/g, '.*');
            current.rules.push({
                allow: key === 'allow',
                pattern: new RegExp(`^${source}${value.endsWith('$') ? '$' : ''}`),
                length: value.length,
            });
        } else if (key === 'crawl-delay' && Number(value) > 0) {
            current.delay = Number(value);
        }
    }
    const ours = groups.filter((g) => g.agents.some((a) => a && a !== '*' && UA_TOKEN.startsWith(a)));
    const chosen = ours.length ? ours : groups.filter((g) => g.agents.includes('*'));
    return {
        rules: chosen.flatMap((g) => g.rules),
        crawlDelayMs: Math.max(0, ...chosen.map((g) => (g.delay ?? 0) * 1000)),
    };
}

/** Longest matching rule wins; Allow wins a tie; no match means allowed. */
function robotsAllows(robots: Robots, url: string): boolean {
    if (robots.unreachable) return false;
    const { pathname, search } = new URL(url);
    let best: { allow: boolean; length: number } | undefined;
    for (const rule of robots.rules) {
        if (!rule.pattern.test(pathname + search)) continue;
        if (!best || rule.length > best.length || (rule.length === best.length && rule.allow)) best = rule;
    }
    return best?.allow ?? true;
}

const robotsByHost = new Map<string, Robots>();
const lastRequestAt = new Map<string, number>();

async function politeWait(url: string) {
    const host = new URL(url).host;
    const gap = Math.max(MIN_HOST_GAP_MS, robotsByHost.get(host)?.crawlDelayMs ?? 0);
    const wait = (lastRequestAt.get(host) ?? 0) + gap - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastRequestAt.set(host, Date.now());
}

async function robotsFor(url: string): Promise<Robots> {
    const { origin, host } = new URL(url);
    let robots = robotsByHost.get(host);
    if (robots) return robots;
    try {
        robots = parseRobots(await fetchPage(`${origin}/robots.txt`, true));
        if (robots.crawlDelayMs) console.log(`   ⏱ ${host}: Crawl-delay ${robots.crawlDelayMs / 1000}s`);
    } catch (err) {
        robots = isClientError(err)
            ? { rules: [], crawlDelayMs: 0 }
            : { rules: [], crawlDelayMs: 0, unreachable: errorMessage(err) };
    }
    robotsByHost.set(host, robots);
    return robots;
}

async function assertRobotsAllow(url: string) {
    const robots = await robotsFor(url);
    if (robots.unreachable) throw new Error(`robots.txt unreachable, not fetching: ${robots.unreachable}`);
    if (!robotsAllows(robots, url)) throw new Error('disallowed by robots.txt');
}

// ── Fetching ──────────────────────────────────────────────────────────────────

async function fetchHtml(url: string): Promise<string> {
    await politeWait(url);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PAGE_TIMEOUT_MS);
    try {
        const response = await fetch(url, {
            headers: { 'user-agent': USER_AGENT, accept: 'text/html,application/xml;q=0.9,*/*;q=0.8' },
            redirect: 'follow',
            signal: controller.signal,
        });
        if (!response.ok) throw new HttpError(response.status);
        return await response.text();
    } finally {
        clearTimeout(timer);
    }
}

/**
 * Some bank indexes render their card grid client-side, and some servers send an
 * incomplete TLS chain that Chromium repairs but Node does not. `raw` returns the
 * response body (robots.txt, sitemaps) instead of the rendered DOM.
 */
async function fetchInBrowser(url: string, raw = false): Promise<string> {
    await politeWait(url);
    const { chromium } = await import('playwright');
    // Some Indian bank CDNs break Chromium's HTTP/2 negotiation
    // (net::ERR_HTTP2_PROTOCOL_ERROR); forcing HTTP/1.1 makes them load.
    const browser = await chromium.launch({ headless: true, args: ['--disable-http2'] });
    try {
        const page = await browser.newPage({ userAgent: USER_AGENT });
        let response;
        try {
            response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: PAGE_TIMEOUT_MS });
        } catch {
            // Retry once with a laxer wait condition before giving up.
            response = await page.goto(url, { waitUntil: 'load', timeout: PAGE_TIMEOUT_MS });
        }
        if (response && !response.ok()) throw new HttpError(response.status());
        if (raw) return (await response?.text()) ?? '';
        await page.waitForTimeout(3000);
        return await page.content();
    } finally {
        await browser.close();
    }
}

/** Static fetch; on a network/TLS/5xx failure (never a 4xx) try the browser once. */
async function fetchPage(url: string, raw = false): Promise<string> {
    try {
        return await fetchHtml(url);
    } catch (staticErr) {
        if (isClientError(staticErr)) throw staticErr;
        try {
            return await fetchInBrowser(url, raw);
        } catch (browserErr) {
            throw new Error(`${errorMessage(staticErr)}; browser: ${errorMessage(browserErr)}`);
        }
    }
}

/** All page URLs in a sitemap, following sitemap indexes. Child failures go to `onError`. */
async function sitemapLocs(url: string, onError: (url: string, message: string) => void, depth = 0): Promise<string[]> {
    try {
        await assertRobotsAllow(url);
        const xml = await fetchPage(url, true);
        const locs = [...xml.matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*([^<\s\]]+)/gi)].map((m) => m[1].replace(/&amp;/g, '&'));
        if (locs.length === 0) throw new Error('no <loc> entries (not a sitemap, or a block page)');
        if (!/<sitemapindex[\s>]/i.test(xml)) return locs;
        if (depth >= 2) throw new Error('sitemap index nested too deep');
        const pages: string[] = [];
        for (const child of locs) pages.push(...(await sitemapLocs(child, onError, depth + 1)));
        return pages;
    } catch (err) {
        onError(url, errorMessage(err));
        return [];
    }
}

function extractLinks(html: string, baseUrl: string, bankSlug: string): Discovered[] {
    const source = DISCOVERY_SOURCES[bankSlug];
    const exclude = source.exclude;
    const byKey = new Map<string, Discovered>();

    const anchorRe = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    for (const match of html.matchAll(anchorRe)) {
        const [, rawHref, innerHtml] = match;
        if (/^(#|mailto:|tel:|javascript:)/i.test(rawHref)) continue;

        let absolute: string;
        try {
            absolute = new URL(rawHref, baseUrl).toString().split('#')[0];
        } catch {
            continue;
        }

        const withoutQuery = absolute.split('?')[0];
        if (!source.linkPattern.test(withoutQuery)) continue;
        if (COMMON_LINK_EXCLUDES.test(withoutQuery)) continue;
        if (exclude?.test(withoutQuery)) continue;

        const text = cleanAnchorText(stripTags(innerHtml));
        const name = looksLikeCardName(text) ? text : nameFromSlug(withoutQuery);
        if (!/card/i.test(name)) continue;

        const key = urlKey(withoutQuery);
        // Prefer an entry whose anchor text gave us a real name.
        const existing = byKey.get(key);
        if (!existing || (looksLikeCardName(text) && !looksLikeCardName(existing.name))) {
            byKey.set(key, { name, url: withoutQuery });
        }
    }

    return [...byKey.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function bankDisplayName(bankSlug: string): string | undefined {
    return BANK_URL_PATTERNS.find(([, slug]) => slug === bankSlug)?.[2];
}

function stubFor(card: Discovered, bankName: string) {
    return {
        name: card.name,
        bankName,
        cardType: 'regular',
        benefits: [],
        feesAndCharges: {
            annual: { value: null, type: 'fixed' },
            joining: { value: null, type: 'fixed' },
            cashWithdrawal: { value: null, type: 'fixed' },
            forex: { value: null, type: 'percentage' },
        },
        link: card.url,
        updatedAt: today,
        dataSource: 'scraped',
        status: 'pending',
    };
}

async function main() {
    const { bankFilter, dryRun, limit, resetPending } = parseArgs();
    const banks = bankFilter ? [bankFilter] : Object.keys(DISCOVERY_SOURCES);
    /** Names already claimed anywhere in the dataset — card names must be unique. */
    const namesAcrossBanks = new Set<string>();
    for (const file of new Set(Object.values(BANK_FILES))) {
        const filePath = path.join(cardsDir, file);
        if (!fs.existsSync(filePath)) continue;
        const records: { name: string; status?: string }[] = JSON.parse(
            fs.readFileSync(filePath, 'utf-8'),
        );
        for (const record of records) {
            if (resetPending && record.status === 'pending') continue;
            namesAcrossBanks.add(record.name.trim().toLowerCase());
        }
    }

    for (const bank of banks) {
        if (!DISCOVERY_SOURCES[bank]) {
            console.error(`Unknown bank "${bank}". Available: ${Object.keys(DISCOVERY_SOURCES).join(', ')}`);
            process.exit(1);
        }
    }

    console.log(`\n🔎 Card discovery — ${dryRun ? 'DRY RUN' : 'LIVE'}`);

    let totalNew = 0;
    const failures: string[] = [];

    for (const bankSlug of banks) {
        const bankName = bankDisplayName(bankSlug);
        const file = BANK_FILES[bankSlug];
        if (!bankName || !file) {
            failures.push(`${bankSlug}: no BANK_FILES / BANK_URL_PATTERNS entry`);
            continue;
        }

        const filePath = path.join(cardsDir, file);
        const onFile: { name: string; link: string; status?: string }[] = fs.existsSync(filePath)
            ? JSON.parse(fs.readFileSync(filePath, 'utf-8'))
            : [];
        const existing = resetPending ? onFile.filter((c) => c.status !== 'pending') : onFile;
        const knownUrls = new Set(existing.map((c) => urlKey(c.link)));

        console.log(
            `\n📦 ${bankSlug} — ${existing.length} card(s) on file` +
            (resetPending && onFile.length !== existing.length
                ? ` (dropped ${onFile.length - existing.length} pending stub(s))`
                : ''),
        );

        const source = DISCOVERY_SOURCES[bankSlug];
        const fail = (url: string, message: string) => {
            console.log(`   ✗ ${url}: ${message}`);
            failures.push(`${bankSlug}: ${url} — ${message}`);
        };
        const found = new Map<string, Discovered>();
        // Same slug on two hosts/paths: keep the first name (anchor text beats a
        // slug), and the shorter URL (the canonical form, e.g. SBI's flat .html).
        const addFound = (card: Discovered) => {
            const key = urlKey(card.url);
            const prev = found.get(key);
            if (!prev) found.set(key, card);
            else if (card.url.length < prev.url.length) found.set(key, { name: prev.name, url: card.url });
        };

        for (const listingUrl of source.listingUrls) {
            try {
                await assertRobotsAllow(listingUrl);
                let links: Discovered[] = [];
                let staticErr: unknown;
                try {
                    links = extractLinks(await fetchHtml(listingUrl), listingUrl, bankSlug);
                } catch (err) {
                    staticErr = err;
                }
                if (isClientError(staticErr)) throw staticErr;
                if (staticErr || links.length < 3) {
                    console.log(
                        `   ↻ ${staticErr ? `static fetch failed (${errorMessage(staticErr)})` : `${links.length} link(s) in static HTML`}, retrying with a browser…`,
                    );
                    try {
                        links = extractLinks(await fetchInBrowser(listingUrl), listingUrl, bankSlug);
                    } catch (browserErr) {
                        if (!staticErr) throw browserErr;
                        throw new Error(`${errorMessage(staticErr)}; browser: ${errorMessage(browserErr)}`);
                    }
                }
                console.log(`   ${listingUrl} → ${links.length} card link(s)`);
                links.forEach(addFound);
            } catch (err) {
                fail(listingUrl, errorMessage(err));
            }
        }

        for (const sitemapUrl of source.sitemapUrls ?? []) {
            let matched = 0;
            const locs = await sitemapLocs(sitemapUrl, fail);
            for (const loc of locs) {
                const url = loc.split(/[?#]/)[0];
                if (!source.linkPattern.test(url) || COMMON_LINK_EXCLUDES.test(url) || source.exclude?.test(url)) continue;
                matched++;
                addFound({ name: nameFromSlug(url), url });
            }
            if (locs.length) console.log(`   ${sitemapUrl} → ${locs.length} URL(s), ${matched} card link(s)`);
        }

        // Never hand the scraper a URL robots.txt forbids (e.g. ICICI Emeralde Private Metal).
        for (const [key, card] of found) {
            const robots = await robotsFor(card.url);
            if (robotsAllows(robots, card.url)) continue;
            console.log(`   ⊘ ${robots.unreachable ? 'robots.txt unreachable for' : 'robots.txt disallows'} ${card.url}`);
            found.delete(key);
        }

        // Banks often serve the same card on two hosts (hdfcbank.com and
        // hdfc.bank.in, indusind.com and indusind.bank.in) — one stub per name.
        const byName = new Map<string, Discovered>();
        for (const card of [...found.values()].sort((a, b) => a.url.localeCompare(b.url))) {
            const nameKey = card.name.toLowerCase().replace(/\s+/g, ' ');
            if (!byName.has(nameKey)) byName.set(nameKey, card);
        }

        const fresh = [...byName.values()]
            .filter((c) => !knownUrls.has(urlKey(c.url)) && !namesAcrossBanks.has(c.name.trim().toLowerCase()))
            .sort((a, b) => a.name.localeCompare(b.name))
            .slice(0, limit);
        for (const card of fresh) namesAcrossBanks.add(card.name.trim().toLowerCase());

        if (fresh.length === 0) {
            console.log(`   ✓ nothing new${resetPending ? ' — rewriting file without pending stubs' : ''}`);
            if (resetPending && !dryRun && onFile.length !== existing.length) {
                fs.writeFileSync(filePath, JSON.stringify(existing, null, 2) + '\n', 'utf-8');
            }
            continue;
        }

        console.log(`   + ${fresh.length} new stub(s):`);
        for (const card of fresh) console.log(`     • ${card.name} — ${card.url}`);
        totalNew += fresh.length;

        if (!dryRun) {
            const next = [...existing, ...fresh.map((c) => stubFor(c, bankName))];
            fs.writeFileSync(filePath, JSON.stringify(next, null, 2) + '\n', 'utf-8');
        }
    }

    console.log('\n' + '═'.repeat(60));
    console.log(`  New pending stubs: ${totalNew}`);
    if (failures.length) {
        console.log(`  Sources that failed: ${failures.length}`);
        for (const f of failures) console.log(`    ✗ ${f}`);
    }
    console.log(
        totalNew > 0 && !dryRun
            ? '\n  Next: GEMINI_API_KEY=… npm run scrape:cards   (fills in the stubs)\n'
            : '\n',
    );
    process.exit(0);
}

main().catch((err) => {
    console.error('Fatal error:', err);
    process.exit(1);
});
