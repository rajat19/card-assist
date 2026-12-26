/**
 * Runtime schema for card data files.
 *
 * The JSON in src/data/cards was previously cast straight to `CreditCard[]`
 * with `as`, so nothing checked it — that is how duplicate categories
 * ("Grocery" vs "Groceries") and unknown enum values got in. Every consumer now
 * goes through this schema: the build-time validator fails CI on bad data, and
 * the app drops individual malformed cards instead of white-screening.
 */

import { z } from 'zod';
import {
    Bank,
    BenefitType,
    CardNetwork,
    CardType,
    type CreditCard,
} from '@/types/creditcard';
import { isCanonicalCategory, normalizeCategory } from '@/lib/categories';

const category = z
    .string()
    .min(1)
    .transform((raw, ctx) => {
        const canonical = normalizeCategory(raw);
        if (!canonical) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                message: `Unknown category "${raw}". Add it to CATEGORIES or map it in ALIASES (src/lib/categories.ts).`,
            });
            return z.NEVER;
        }
        return canonical;
    });

const feeItem = z.object({
    // null = not published. Absent is treated as null by the loader.
    value: z.number().nullable().default(null),
    type: z.enum(['fixed', 'percentage']).default('fixed'),
    description: z.string().optional(),
});

const feeWaiver = z.object({
    minAnnualSpendInr: z.number().nullable().default(null),
    description: z.string().optional(),
});

const benefit = z.object({
    category,
    type: z.nativeEnum(BenefitType),
    value: z.number().nonnegative(),
    perInr: z.number().positive().optional(),
    description: z.string().optional(),
    conditions: z.string().optional(),
    capPerMonthInr: z.number().nonnegative().nullable().optional(),
    capPerYearInr: z.number().nonnegative().nullable().optional(),
    minTxnInr: z.number().nonnegative().nullable().optional(),
});

const perk = z.object({
    category,
    title: z.string().min(1),
    description: z.string().optional(),
});

const loungeItem = z.object({
    quantity: z.number().int().nonnegative(),
    precondition: z.string().default(''),
});

const openDataSource = z.object({
    name: z.string().min(1),
    url: z.string().url(),
    license: z.string().min(1),
    snapshot: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'snapshot must be YYYY-MM-DD'),
});

const openData = z.object({
    sources: z.array(openDataSource).min(1),
    filled: z.record(z.number()).optional(),
    placeholderLink: z.boolean().optional(),
    crossCheck: z
        .object({
            date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'crossCheck.date must be YYYY-MM-DD'),
            agreed: z.number().int().nonnegative(),
            conflicts: z.array(z.string()),
        })
        .optional(),
});

const feesAndCharges = z.object({
    annual: feeItem,
    joining: feeItem,
    cashWithdrawal: feeItem,
    forex: feeItem,
    annualFeeWaiver: feeWaiver.optional(),
    educationTransaction: feeItem.nullish(),
    walletLoad: feeItem.nullish(),
    utilityBillPayment: feeItem.nullish(),
    rentTransaction: feeItem.nullish(),
    fuelTransaction: feeItem.nullish(),
    other: feeItem.nullish(),
});

export const cardSchema = z
    .object({
        name: z.string().min(1),
        bankName: z.nativeEnum(Bank),
        cardType: z.nativeEnum(CardType),
        description: z.string().optional(),
        networks: z.array(z.nativeEnum(CardNetwork)).optional(),
        benefits: z.array(benefit).default([]),
        perks: z.array(perk).optional(),
        feesAndCharges,
        link: z.string().url(),
        lounge: z
            .object({
                domestic: loungeItem.nullish(),
                international: loungeItem.nullish(),
            })
            .nullish(),
        updatedAt: z
            .string()
            .regex(/^\d{4}-\d{2}-\d{2}$/, 'updatedAt must be YYYY-MM-DD')
            .optional(),
        dataSource: z.enum(['manual', 'scraped', 'open-data']).optional(),
        openData: openData.optional(),
        status: z.enum(['published', 'pending']).default('published'),
    })
    .superRefine((card, ctx) => {
        if (card.status === 'published' && card.benefits.length === 0) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['benefits'],
                message: 'A published card must have at least one benefit (use status "pending" for stubs awaiting a scrape).',
            });
        }
    });

export type ParsedCard = z.infer<typeof cardSchema>;

export interface ParseFailure {
    name: string;
    issues: string[];
}

export interface ParseResult {
    cards: CreditCard[];
    failures: ParseFailure[];
}

const nullToUndefined = <T>(value: T | null | undefined): T | undefined =>
    value == null ? undefined : value;

/** Narrow the parsed shape to the app's `CreditCard` type. */
function toCreditCard(parsed: ParsedCard): CreditCard {
    const lounge = nullToUndefined(parsed.lounge);
    return {
        ...parsed,
        lounge: lounge
            ? {
                domestic: nullToUndefined(lounge.domestic),
                international: nullToUndefined(lounge.international),
            }
            : undefined,
        feesAndCharges: {
            ...parsed.feesAndCharges,
            educationTransaction: nullToUndefined(parsed.feesAndCharges.educationTransaction),
            walletLoad: nullToUndefined(parsed.feesAndCharges.walletLoad),
            utilityBillPayment: nullToUndefined(parsed.feesAndCharges.utilityBillPayment),
            rentTransaction: nullToUndefined(parsed.feesAndCharges.rentTransaction),
            fuelTransaction: nullToUndefined(parsed.feesAndCharges.fuelTransaction),
            other: nullToUndefined(parsed.feesAndCharges.other),
        },
    };
}

/**
 * Parse raw card records, keeping the good ones and reporting the bad ones.
 * `pending` cards are excluded from the returned list — they have no data yet.
 */
export function parseCards(raw: unknown[]): ParseResult {
    const cards: CreditCard[] = [];
    const failures: ParseFailure[] = [];

    for (const record of raw) {
        const result = cardSchema.safeParse(record);
        if (!result.success) {
            const name =
                record && typeof record === 'object' && 'name' in record
                    ? String((record as { name: unknown }).name)
                    : '<unnamed>';
            failures.push({
                name,
                issues: result.error.issues.map((i) => `${i.path.join('.') || 'root'}: ${i.message}`),
            });
            continue;
        }
        if (result.data.status === 'pending') continue;
        cards.push(toCreditCard(result.data));
    }

    return { cards, failures };
}

/** Categories that pass the schema but are not canonical — used by the validator. */
export function nonCanonicalCategories(raw: unknown[]): string[] {
    const found = new Set<string>();
    for (const record of raw) {
        if (!record || typeof record !== 'object') continue;
        const entries = [
            ...((record as { benefits?: { category?: unknown }[] }).benefits ?? []),
            ...((record as { perks?: { category?: unknown }[] }).perks ?? []),
        ];
        for (const entry of entries) {
            const value = entry?.category;
            if (typeof value === 'string' && !isCanonicalCategory(value)) found.add(value);
        }
    }
    return [...found].sort((a, b) => a.localeCompare(b));
}
