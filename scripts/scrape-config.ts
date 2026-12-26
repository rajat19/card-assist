/** Shared configuration for the card scraper */

/** Gemini model to use for data extraction */
export const GEMINI_MODEL = 'gemini-2.5-flash';

/** Maximum time (ms) to wait for a page to load */
export const PAGE_TIMEOUT_MS = 30_000;

/** Delay between scraping each card URL (ms) to stay within API rate limits */
export const SCRAPE_DELAY_MS = 5_000;

/** Max retries on rate-limit (429) errors */
export const MAX_RETRIES = 3;

/** Number of cards to process in a single Gemini API call */
export const BATCH_SIZE = 5;

/** Initial backoff delay (ms) for retry — doubles on each attempt */
export const INITIAL_BACKOFF_MS = 35_000;

/** If a numeric fee changes by more than this factor, flag it as suspicious */
export const SUSPICIOUS_CHANGE_FACTOR = 5;

/** Path to the per-bank card JSON files relative to project root */
export const CARDS_DIR = 'src/data/cards';

/** Bank slug to file mapping — add new banks here */
export const BANK_FILES: Record<string, string> = {
    'axis': 'axis.json',
    'hdfc': 'hdfc.json',
    'icici': 'icici.json',
    'idfc-first': 'idfc-first.json',
    'federal': 'federal.json',
    'indusind': 'indusind.json',
    'rbl': 'rbl.json',
    'sbi': 'sbi.json',
    'yes': 'yes.json',
    'au': 'au.json',
    'hsbc': 'hsbc.json',
    'kotak': 'kotak.json',
    'bank-of-baroda': 'bank-of-baroda.json',
};

/**
 * URL host patterns → bank slug + display name, checked in order.
 * Patterns are anchored to the host to avoid accidental substring matches
 * (a bare /au/ used to swallow any URL containing "au", e.g. yesbank.in/autopay).
 */
export const BANK_URL_PATTERNS: [RegExp, string, string][] = [
    [/(^|\.)axis(bank)?(\.bank)?\.(com|in)/, 'axis', 'Axis Bank'],
    [/(^|\.)(au|aubank)(\.bank)?\.(in|com)/, 'au', 'AU Bank'],
    [/(^|\.)hdfc(bank)?(\.bank)?\.(com|in)/, 'hdfc', 'HDFC Bank'],
    [/(^|\.)hsbc\./, 'hsbc', 'HSBC Bank'],
    [/(^|\.)icici(bank)?(\.bank)?\.(com|in)/, 'icici', 'ICICI Bank'],
    [/(^|\.)idfcfirst(bank)?\./, 'idfc-first', 'IDFC First Bank'],
    [/(^|\.)federal(bank)?\./, 'federal', 'Federal Bank'],
    [/(^|\.)indusind\./, 'indusind', 'IndusInd Bank'],
    [/(^|\.)rbl(bank)?\./, 'rbl', 'RBL Bank'],
    [/(^|\.)(sbicard|sbi)\./, 'sbi', 'SBI Bank'],
    [/(^|\.)(yes(bank)?|uni)\./, 'yes', 'Yes Bank'],
    [/(^|\.)kotak\./, 'kotak', 'Kotak Mahindra Bank'],
    [/(^|\.)(bobcard|bobfinancial|bankofbaroda)\./, 'bank-of-baroda', 'Bank of Baroda'],
];

/**
 * Where to look for cards we don't have yet. `scripts/discover-cards.ts` reads
 * each listing page, keeps links matching `linkPattern` (minus `exclude`), and
 * writes any new ones as `status: "pending"` stubs for the scraper to fill in.
 *
 * This is deliberately discovery-driven: card URLs are read off the bank's own
 * index rather than hand-guessed, so coverage widens without inventing data.
 */
export interface DiscoverySource {
    listingUrls: string[];
    /**
     * Sitemap files (or sitemap indexes) listed in the bank's robots.txt. Each
     * <loc> goes through linkPattern/exclude like an index link.
     */
    sitemapUrls?: string[];
    /** Href must match this to be considered a card detail page. */
    linkPattern: RegExp;
    /** Hrefs matching this are dropped (calculators, blogs, service pages). */
    exclude?: RegExp;
}

/**
 * Non-card pages that show up under card URL prefixes on most bank sites:
 * editorial content, calculators, service flows, and the listing pages
 * themselves.
 */
export const COMMON_LINK_EXCLUDES = new RegExp(
    [
        // Editorial / help content
        /\/(blogs?|articles?|stories-in-focus|faqs?|learning-centre|resources)\//,
        // Tools and service flows (as the final path segment)
        /\/(compare[\w-]*|[\w-]*calculator|simplyfier|apply[\w-]*|block[\w-]*|lost[\w-]*|activate[\w-]*|customer-care|net-?banking|login|kfs|category|network-guide|sitemap|undefined|offers|[\w-]*reviews?|add-on[\w-]*|[\w-]+-(test|old))\/?(\.(html|page))?$/,
        // Listing / marketing index pages — must be the whole tail, otherwise
        // this would swallow every /credit-cards/<slug> product page.
        /\/(credit-?cards?|cards?|co-branded-credit-cards|credit-card-(emi|types|offers|bill)|all-cards|explore[\w-]*|services)\/?(\.(html|page))?$/,
        // Product pages are singular ("…-credit-card"); a plural tail marks a
        // category landing page ("premium-and-super-premium-credit-cards").
        /-credit-cards\/?(\.(html|page))?$/,
        // Audience landing pages ("credit-card-for-students", "…-for-housewife").
        /\/credit-card-for-[\w-]+\/?(\.(html|page))?$/,
        // Key-facts / terms documents rendered as pages.
        /\/(mitc|kfs|tnc)[\w-]*\/?(\.(html|page))?$/,
        // "<benefit>-credit-card" with no brand is a category page, not a product
        // (e.g. /travel-credit-card, /rupay-credit-card, /lifetime-free-credit-card).
        /\/(travel|rupay|rewards?|shopping|fuel|cashback|lifetime-free|premium|super-premium|entry-level|best|student|women|secured|virtual|instant|upi|emi|referral[\w-]*|first)-credit-card\/?(\.(html|page))?$/,
        // Topic pages that merely mention cards
        /(cibil-score|credit-score|how-to-|what-is-|benefits-of-|eligibility|documents-required)/,
        // Non-consumer products
        /(business|corporate|commercial|forex|debit|prepaid)-?(credit-)?card/,
        /\/business[-/]/,
        // Assets and content repositories
        /\.(pdf|jpe?g|png|zip|docx?)$/,
        /\/content\/dam\//,
    ]
        .map((r) => r.source)
        .join('|'),
    'i',
);

export const DISCOVERY_SOURCES: Record<string, DiscoverySource> = {
    'axis': {
        listingUrls: [
            'https://www.axisbank.com/retail/cards/credit-card',
            'https://www.axis.bank.in/cards/credit-card',
        ],
        sitemapUrls: ['https://www.axis.bank.in/sitemap-english.xml'],
        linkPattern: /\/(retail\/)?cards\/credit-card\/[a-z0-9-]+$/i,
    },
    'hdfc': {
        listingUrls: [
            'https://www.hdfcbank.com/personal/pay/cards/credit-cards',
            'https://www.hdfc.bank.in/credit-cards',
        ],
        sitemapUrls: ['https://www.hdfc.bank.in/sitemap.xml'],
        linkPattern: /\/credit-cards?\/[a-z0-9-]+(\.html)?$/i,
        exclude: /credit-card-against-fd|upi-rupay-credit-card\.html|terms-and-conditions|membership-kit|\/easyemi\/|international-credit-card/i,
    },
    'icici': {
        listingUrls: ['https://www.icici.bank.in/personal-banking/cards/credit-card'],
        sitemapUrls: ['https://www.icici.bank.in/personal-banking-sitemap.xml'],
        // Product slugs end in "-card"; co-brands nest one level down
        // (…/credit-card/<brand>/<card>). The sitemap's other pages are service
        // flows (address-change-request, generate-pin-online, …).
        linkPattern: /\/cards?\/credit-card\/(?:[a-z0-9-]*-card|[a-z0-9-]+\/[a-z0-9-]*(?:card|rubyx|sapphiro|coral|emeralde|parakram)[a-z0-9-]*)$/i,
        // emeralde-private-metal is disallowed in robots.txt; the rest are non-product pages.
        exclude: /emeralde-private-metal-credit-card|emi-products|list-of-branches|benefits-and-features|faqs?$|terms-condition/i,
    },
    'idfc-first': {
        listingUrls: ['https://www.idfcfirst.bank.in/credit-card'],
        sitemapUrls: ['https://www.idfcfirst.bank.in/sitemap.xml'],
        // Top-level only: the sitemap also has …/frequently-asked-questions/cards/credit-card/*
        // and /rural-banking/credit-card/* pages.
        linkPattern: /^https?:\/\/[^/]+\/credit-card\/[a-z0-9-]+$/i,
        exclude: /\/credit-card\/(benefits|credit-card-referral-program|quick-cash|credit-card-balance-conversion|payment-passkey)$/i,
    },
    'federal': {
        // The HTML index is behind Radware bot protection, so it is deliberately not
        // fetched. The sitemap is listed in robots.txt (Crawl-delay: 5) and is the only
        // automated source. Card *content* needs the manual/PDF route; see
        // docs/research/data-sources.md.
        listingUrls: [],
        sitemapUrls: ['https://www.federal.bank.in/sitemap.xml'],
        linkPattern: /federal\.bank\.in\/(?:visa-|rupay-)?(?:celesta|imperio|signet|wave)[a-z0-9-]*credit-card$/i,
    },
    'indusind': {
        // indusind.com redirects here (and was unreachable in testing).
        listingUrls: ['https://www.indusind.bank.in/in/en/personal/cards/credit-card.html'],
        linkPattern: /\/credit-card\/[a-z0-9-]+\.html$/i,
    },
    'rbl': {
        listingUrls: ['https://www.rblbank.com/personal-banking/cards/credit-cards'],
        linkPattern: /\/cards\/credit-cards\/[a-z0-9-]+$/i,
    },
    'sbi': {
        listingUrls: ['https://www.sbicard.com/en/personal/credit-cards.page'],
        sitemapUrls: ['https://www.sbicard.com/sitemap.xml'],
        // Flat .html is canonical; the nested .page form redirects to it. Both share
        // a final slug, so discovery keeps one.
        linkPattern: /\/en\/personal\/credit-cards\/(?:[a-z0-9-]+\/)?[a-z0-9-]+\.(?:page|html)$/i,
    },
    'yes': {
        // yesbank.in redirects here. The index is client-rendered (no card links in
        // static HTML), so without a browser the sitemap is the only source.
        listingUrls: ['https://www.yes.bank.in/personal-banking/yes-individual/cards/credit-cards'],
        sitemapUrls: ['https://www.yes.bank.in/sitemap-index.xml'],
        // Product slugs end in "-card(s)" (NRI variants add "-nri"); the same folder
        // holds service pages (bill-payment, closure, instant-emi, …).
        linkPattern: /\/personal-banking\/[a-z-]+\/(?:cards\/)?credit-cards?\/[a-z0-9-]*-cards?(?:-nri)?$/i,
        exclude: /credit-card-(comparison|e-kit|application-status)/i,
    },
    'au': {
        listingUrls: ['https://www.aubank.in/personal-banking/credit-cards'],
        linkPattern: /\/personal-banking\/credit-cards\/[a-z0-9-/]+$/i,
        exclude: /convert-to-emi|smartloan|xpress-loan|instapay|contactless-payment/i,
    },
    'hsbc': {
        listingUrls: ['https://www.hsbc.co.in/credit-cards/'],
        sitemapUrls: ['https://www.hsbc.bank.in/sitemaps-pages.xml'],
        linkPattern: /\/credit-cards\/products\/[a-z0-9-]+\/?$/i,
    },
    'kotak': {
        listingUrls: ['https://www.kotak.bank.in/en/personal-banking/cards/credit-cards.html'],
        sitemapUrls: ['https://www.kotak.bank.in/sitemap-personalbanking.xml'],
        linkPattern: /\/cards\/credit-cards\/[a-z0-9-]+\.html$/i,
        exclude: /credit-card-(activation|faqs|instant-callback)|claim-credit-card|corporate-|biz-|callback-old/i,
    },
    'bank-of-baroda': {
        // TLS: www.bobcard.co.in omits its intermediate cert, so Node's fetch fails.
        // Do not disable verification; discovery falls back to the browser, and if
        // that fails too the MITC PDFs are the source.
        listingUrls: ['https://www.bobcard.co.in/credit-card-types'],
        linkPattern: /bobcard\.co\.in\/[a-z0-9-]*card[a-z0-9-]*$/i,
    },
};

/**
 * Retry a function with exponential backoff on 429 (rate limit) errors.
 * Extracts retry delay from the error response when available.
 */
export async function retryWithBackoff<T>(
    fn: () => Promise<T>,
    label: string,
    maxRetries = MAX_RETRIES,
    initialBackoff = INITIAL_BACKOFF_MS,
): Promise<T> {
    let lastError: unknown;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
            return await fn();
        } catch (err: unknown) {
            lastError = err;
            const is429 = err instanceof Error && ('status' in err && (err as { status: number }).status === 429);
            if (!is429 || attempt === maxRetries) throw err;

            // Try to extract retry delay from error message
            let waitMs = initialBackoff * Math.pow(2, attempt);
            const retryMatch = String(err).match(/retry in ([\d.]+)s/i);
            if (retryMatch) {
                waitMs = Math.ceil(parseFloat(retryMatch[1]) * 1000) + 1000; // add 1s buffer
            }

            console.log(`     ⏳ Rate limited (attempt ${attempt + 1}/${maxRetries}), waiting ${(waitMs / 1000).toFixed(0)}s...`);
            await new Promise((r) => setTimeout(r, waitMs));
        }
    }
    throw lastError;
}
