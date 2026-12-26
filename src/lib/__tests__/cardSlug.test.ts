import { describe, expect, it } from 'vitest';
import { CREDIT_CARDS } from '@/data/creditCards';
import { cardSlug, slugify } from '@/lib/slug';

describe('card slugs', () => {
    it('are unique across the catalogue', () => {
        const seen = new Map<string, string>();
        const collisions: string[] = [];
        for (const card of CREDIT_CARDS) {
            const slug = cardSlug(card);
            const other = seen.get(slug);
            if (other) collisions.push(`${slug}: "${other}" vs "${card.name}"`);
            seen.set(slug, card.name);
        }
        expect(collisions).toEqual([]);
    });

    it('are URL-safe and non-empty', () => {
        for (const card of CREDIT_CARDS) expect(cardSlug(card)).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    });

    it('spell out symbols so near-identical names stay distinct', () => {
        expect(slugify('Kotak Air+ Credit Card')).toBe('kotak-air-plus-credit-card');
        expect(slugify('Kotak Air Credit Card')).toBe('kotak-air-credit-card');
        expect(slugify('Times Black ICICI Bank Credit Card')).toBe('times-black-icici-bank-credit-card');
        expect(slugify('Café & Dining')).toBe('cafe-and-dining');
    });
});
