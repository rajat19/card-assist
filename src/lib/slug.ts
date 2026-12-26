import type { CreditCard } from '@/types/creditcard';

/**
 * URL slug for a card page: `/cards/<slug>/`. Derived from the card name only,
 * so it stays stable as long as the name does — renaming a card changes its
 * URL. `+` and `&` are spelled out so "Air" and "Air+" don't collide;
 * cardSlug.test.ts fails the build on any collision.
 */
export function slugify(name: string): string {
    return name
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/\+/g, ' plus ')
        .replace(/&/g, ' and ')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

export const cardSlug = (card: Pick<CreditCard, 'name'>) => slugify(card.name);

/** Path of a card's page, relative to the router basename. */
export const cardPath = (card: Pick<CreditCard, 'name'>) => `/cards/${cardSlug(card)}/`;

/** `<title>` of a card page; shared by the prerendered HTML and the SPA. */
export const cardPageTitle = (card: Pick<CreditCard, 'name'>) =>
    `${card.name} — fees, rewards and lounge access | CardAssist`;
