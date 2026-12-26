import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Index from '@/pages/Index';
import { CompareProvider } from '@/contexts/CompareContext';
import { CREDIT_CARDS } from '@/data/creditCards';
import { matchesQuickFilters } from '@/lib/quickFilters';
import { estimateNetValue } from '@/lib/netValue';

// jsdom has no layout; Radix's slider only needs the constructor to exist.
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };

afterEach(() => {
    cleanup();
    localStorage.clear();
});

const renderIndex = async () => {
    render(
        <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <CompareProvider>
                <Index />
            </CompareProvider>
        </MemoryRouter>,
    );
    // The card list is a lazy chunk.
    await screen.findByText('All Credit Cards');
};

const cardTitles = () => screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);

describe('Index', () => {
    it('quick-filter chips narrow the list', async () => {
        await renderIndex();
        const expected = CREDIT_CARDS.filter((c) => matchesQuickFilters(c, ['lifetimeFree']));
        expect(expected.length).toBeGreaterThan(0);
        expect(expected.length).toBeLessThan(CREDIT_CARDS.length);

        const chip = screen.getByRole('button', { name: 'Lifetime free' });
        fireEvent.click(chip);

        expect(chip.getAttribute('aria-pressed')).toBe('true');
        expect(screen.getByText(`Showing ${expected.length} of ${CREDIT_CARDS.length} credit cards`)).toBeTruthy();
        const allowed = new Set(expected.map((c) => c.name));
        expect(cardTitles().length).toBe(Math.min(expected.length, 24)); // first page
        for (const title of cardTitles()) expect(allowed.has(title!)).toBe(true);
        for (const fee of screen.getAllByText('Annual fee')) expect(fee.nextElementSibling?.textContent).toBe('Free');
    });

    it('entering a spend profile switches the sort to net value', async () => {
        await renderIndex();
        const sort = screen.getByRole('combobox', { name: 'Sort cards' });
        expect(sort.textContent).toBe('Best overall (score)');

        fireEvent.click(screen.getByRole('button', { name: /Your spending/ }));
        fireEvent.click(screen.getByRole('button', { name: 'Online-first' }));

        expect(sort.textContent).toBe('Best value for my spending');
        // The preset is persisted, so read it back rather than copying it here.
        const profile = JSON.parse(localStorage.getItem('card-assist:spend-profile')!);
        const best = [...CREDIT_CARDS].sort(
            (a, b) => estimateNetValue(b, profile).netAnnualValueInr - estimateNetValue(a, profile).netAnnualValueInr,
        )[0];
        expect(cardTitles()[0]).toBe(best.name);
        expect(screen.getAllByText(/Worth to you \/ year/).length).toBeGreaterThan(0);
    });
});
