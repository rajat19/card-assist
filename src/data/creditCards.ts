import { parseCards } from '@/lib/cardSchema';
import type { CreditCard } from '@/types/creditcard';

import auCards from './cards/au.json';
import axisCards from './cards/axis.json';
import bobCards from './cards/bank-of-baroda.json';
import federalCards from './cards/federal.json';
import hdfcCards from './cards/hdfc.json';
import hsbcCards from './cards/hsbc.json';
import iciciCards from './cards/icici.json';
import idfcFirstCards from './cards/idfc-first.json';
import indusindCards from './cards/indusind.json';
import kotakCards from './cards/kotak.json';
import rblCards from './cards/rbl.json';
import sbiCards from './cards/sbi.json';
import yesCards from './cards/yes.json';

const RAW_CARDS: unknown[] = [
  ...auCards,
  ...axisCards,
  ...bobCards,
  ...federalCards,
  ...hdfcCards,
  ...hsbcCards,
  ...iciciCards,
  ...idfcFirstCards,
  ...indusindCards,
  ...kotakCards,
  ...rblCards,
  ...sbiCards,
  ...yesCards,
];

const { cards, failures } = parseCards(RAW_CARDS);

// A malformed record drops that one card rather than breaking the whole page.
// `npm run validate:cards` turns the same failures into a CI error.
if (failures.length > 0) {
  console.error(
    `[card-assist] ${failures.length} card(s) failed validation and were skipped:\n` +
    failures.map((f) => `  • ${f.name}: ${f.issues.join('; ')}`).join('\n'),
  );
}

/** Every card with usable data, alphabetical. Pending stubs are excluded. */
export const CREDIT_CARDS: CreditCard[] = [...cards].sort((a, b) => a.name.localeCompare(b.name));

/** Discovered cards still waiting on a scrape — surfaced as a coverage note. */
export const PENDING_CARD_COUNT = RAW_CARDS.filter(
  (c) => (c as { status?: string }).status === 'pending',
).length;
