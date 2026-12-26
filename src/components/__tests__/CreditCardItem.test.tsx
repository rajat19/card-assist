import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import CreditCardItem from '@/components/CreditCardItem';
import { CompareProvider } from '@/contexts/CompareContext';
import { scoreCard } from '@/lib/cardScore';
import { Bank, BenefitType, CardType, type CreditCard } from '@/types/creditcard';

afterEach(cleanup);

const card = (over: Partial<CreditCard['feesAndCharges']> = {}): CreditCard => ({
    name: 'Test Card',
    bankName: Bank.ICICI_BANK,
    cardType: CardType.REGULAR,
    benefits: [{ category: 'General', type: BenefitType.CASHBACK, value: 1.5 }],
    feesAndCharges: {
        annual: { value: 2500, type: 'fixed' },
        joining: { value: 500, type: 'fixed' },
        cashWithdrawal: { value: null, type: 'fixed' },
        forex: { value: 3.5, type: 'percentage' },
        ...over,
    },
    link: 'https://example.com/card',
});

const renderItem = (c: CreditCard) =>
    render(
        <CompareProvider>
            <CreditCardItem card={c} />
        </CompareProvider>,
    );

/** The value line of a grid stat tile, found by its label. */
const stat = (label: string) => screen.getByText(label).nextElementSibling?.textContent;

describe('CreditCardItem', () => {
    it('shows the score, fees and forex', () => {
        const c = card();
        renderItem(c);
        const { total } = scoreCard(c);
        expect(within(screen.getByLabelText(`Score ${total} out of 100`)).getByText(String(total))).toBeTruthy();
        expect(stat('Annual fee')).toBe('₹2,500');
        expect(screen.getByText('joining ₹500')).toBeTruthy();
        expect(stat('Forex')).toBe('3.5%');
    });

    it('says "Not listed" for unknown fees instead of implying they are free', () => {
        renderItem(card({ annual: { value: null, type: 'fixed' }, forex: { value: null, type: 'percentage' } }));
        expect(stat('Annual fee')).toBe('Not listed');
        expect(stat('Forex')).toBe('Not listed');
    });

    it('labels a zero annual fee as free', () => {
        renderItem(card({ annual: { value: 0, type: 'fixed' } }));
        expect(stat('Annual fee')).toBe('Free');
    });
});
