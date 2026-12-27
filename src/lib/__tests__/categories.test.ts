import { describe, expect, it } from 'vitest';
import {
    CATEGORIES,
    categoryChain,
    isCanonicalCategory,
    normalizeCategory,
} from '@/lib/categories';

describe('normalizeCategory', () => {
    it('accepts canonical categories regardless of case', () => {
        expect(normalizeCategory('Groceries')).toBe('Groceries');
        expect(normalizeCategory('groceries')).toBe('Groceries');
        expect(normalizeCategory('  Online Shopping  ')).toBe('Online Shopping');
    });

    it('folds the duplicates that were in the data files', () => {
        expect(normalizeCategory('Grocery')).toBe('Groceries');
        expect(normalizeCategory('International Spend')).toBe('International');
    });

    it('maps common scraper synonyms', () => {
        expect(normalizeCategory('bill payments')).toBe('Utilities');
        expect(normalizeCategory('food delivery')).toBe('Dining');
        expect(normalizeCategory('other spends')).toBe('General');
        expect(normalizeCategory('e-commerce')).toBe('Online Shopping');
    });

    it('rejects unknown categories instead of inventing one', () => {
        expect(normalizeCategory('Interplanetary Travel')).toBeNull();
        expect(normalizeCategory('')).toBeNull();
    });

    it('has no alias that collides with a canonical name', () => {
        for (const category of CATEGORIES) {
            expect(isCanonicalCategory(category)).toBe(true);
            expect(normalizeCategory(category)).toBe(category);
        }
    });
});

describe('categoryChain', () => {
    it('generalises merchants to their spend category and then to General', () => {
        expect(categoryChain('Amazon')).toEqual(['Amazon', 'Online Shopping', 'Shopping', 'General']);
        expect(categoryChain('Swiggy')).toEqual(['Swiggy', 'Dining', 'General']);
    });

    it('always ends at General without duplicating it', () => {
        expect(categoryChain('General')).toEqual(['General']);
        for (const category of CATEGORIES) {
            const chain = categoryChain(category);
            expect(chain[chain.length - 1]).toBe('General');
            expect(chain.filter((c) => c === 'General')).toHaveLength(1);
        }
    });

    it('normalises before walking the chain', () => {
        expect(categoryChain('Grocery')).toContain('Groceries');
    });
});
