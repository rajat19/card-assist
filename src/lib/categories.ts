/**
 * Canonical spend-category taxonomy.
 *
 * Card data files may only use categories from CATEGORIES. Anything else is a
 * data error — either add an alias below (if it's a synonym) or add a new
 * canonical category. `npm run validate:cards` enforces this in CI.
 */

export const CATEGORIES = [
    // Merchant-specific
    'Amazon',
    'Flipkart',
    'Myntra',
    'Swiggy',
    'Zomato',
    'Uber',
    'Ola',
    'BookMyShow',
    'BigBasket',
    'Adani',
    // Generic spend
    'Dining',
    'Groceries',
    'Shopping',
    'Online Shopping',
    'Travel',
    'Flights',
    'Hotels',
    'Fuel',
    'Entertainment',
    'Utilities',
    'Rent',
    'Education',
    'Insurance',
    'Telecom',
    'Wallet Load',
    'International',
    'Lifestyle',
    'Health',
    'Golf',
    'General',
] as const;

export type Category = typeof CATEGORIES[number];

const CATEGORY_SET: ReadonlySet<string> = new Set(CATEGORIES);

/**
 * Synonyms seen in scraped data → canonical category.
 * Keys are compared lowercased and whitespace-collapsed.
 */
const ALIASES: Record<string, Category> = {
    'grocery': 'Groceries',
    'groceries & supermarket': 'Groceries',
    'supermarket': 'Groceries',
    'departmental stores': 'Groceries',
    'international spend': 'International',
    'international spends': 'International',
    'international transactions': 'International',
    'forex': 'International',
    'overseas': 'International',
    'online': 'Online Shopping',
    'ecommerce': 'Online Shopping',
    'e-commerce': 'Online Shopping',
    'online spends': 'Online Shopping',
    'movies': 'Entertainment',
    'movie': 'Entertainment',
    'food delivery': 'Dining',
    'restaurants': 'Dining',
    'restaurant': 'Dining',
    'bill payments': 'Utilities',
    'bill payment': 'Utilities',
    'utility': 'Utilities',
    'utility bills': 'Utilities',
    'petrol': 'Fuel',
    'diesel': 'Fuel',
    'fuel surcharge': 'Fuel',
    'airlines': 'Flights',
    'air travel': 'Flights',
    'flight': 'Flights',
    'hotel': 'Hotels',
    'rent payment': 'Rent',
    'rent payments': 'Rent',
    'school fees': 'Education',
    'education fees': 'Education',
    'mobile': 'Telecom',
    'broadband': 'Telecom',
    'telecom & broadband': 'Telecom',
    'wallet': 'Wallet Load',
    'wallet loads': 'Wallet Load',
    'other spends': 'General',
    'others': 'General',
    'other': 'General',
    'all spends': 'General',
    'base rate': 'General',
    'everyday spends': 'General',
};

const clean = (raw: string) => raw.trim().replace(/\s+/g, ' ');

/** Case-insensitive exact match against the canonical list. */
function canonicalCase(value: string): Category | undefined {
    const lower = value.toLowerCase();
    return CATEGORIES.find((c) => c.toLowerCase() === lower);
}

/**
 * Map a raw category string to its canonical form.
 * Returns `null` when the value is not recognised — callers decide whether that
 * is a hard error (validation) or a pass-through (display).
 */
export function normalizeCategory(raw: string): Category | null {
    const value = clean(raw);
    if (!value) return null;
    return canonicalCase(value) ?? ALIASES[value.toLowerCase()] ?? null;
}

export function isCanonicalCategory(value: string): value is Category {
    return CATEGORY_SET.has(clean(value));
}

/**
 * Category generalisation chain, most specific first, always ending at
 * 'General'. Used to decide whether a card's benefit applies to a given spend:
 * a card earning on "Online Shopping" also covers Amazon spend.
 */
const PARENTS: Partial<Record<Category, Category[]>> = {
    Amazon: ['Online Shopping', 'Shopping'],
    Flipkart: ['Online Shopping', 'Shopping'],
    Myntra: ['Online Shopping', 'Shopping'],
    BigBasket: ['Groceries', 'Online Shopping'],
    Swiggy: ['Dining'],
    Zomato: ['Dining'],
    BookMyShow: ['Entertainment'],
    Uber: ['Travel'],
    Ola: ['Travel'],
    Flights: ['Travel'],
    Hotels: ['Travel'],
    'Online Shopping': ['Shopping'],
    Telecom: ['Utilities'],
};

export function categoryChain(category: string): string[] {
    const canonical = normalizeCategory(category) ?? category;
    const chain = [canonical, ...(PARENTS[canonical as Category] ?? [])];
    if (!chain.includes('General')) chain.push('General');
    return chain;
}

/** Categories offered in the spend-profile estimator, in display order. */
export const SPEND_PROFILE_CATEGORIES: Category[] = [
    'Online Shopping',
    'Dining',
    'Groceries',
    'Fuel',
    'Travel',
    'Utilities',
    'Entertainment',
    'General',
];
