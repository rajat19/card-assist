export enum Bank {
  AXIS_BANK = 'Axis Bank',
  FEDERAL_BANK = 'Federal Bank',
  HDFC_BANK = 'HDFC Bank',
  ICICI_BANK = 'ICICI Bank',
  IDFC_FIRST_BANK = 'IDFC First Bank',
  INDUSIND_BANK = 'IndusInd Bank',
  RBL_BANK = 'RBL Bank',
  SBI_BANK = 'SBI Bank',
  YES_BANK = 'Yes Bank',
  KOTAK_MAHINDRA_BANK = 'Kotak Mahindra Bank',
  BANK_OF_BARODA = 'Bank of Baroda',
  AU_BANK = 'AU Bank',
  HSBC_BANK = 'HSBC Bank',
}

export enum CardType {
  PREMIUM = 'premium',
  REGULAR = 'regular',
  ENTRY = 'entry',
  COBRAND = 'cobrand',
}

export enum CardNetwork {
  VISA = 'Visa',
  MASTERCARD = 'Mastercard',
  RUPAY = 'RuPay',
  AMEX = 'American Express',
  DINERS = 'Diners Club',
}

export enum BenefitType {
  CASHBACK = 'cashback',
  REWARD_POINTS = 'reward_points',
  VOUCHER = 'voucher',
  FIXED = 'fixed',
  MILES = 'miles',
  DISCOUNT = 'discount',
  WAIVER = 'waiver',
  REBATE = 'rebate',
  REIMBURSEMENT = 'reimbursement',
}

export interface Benefit {
  category: string;
  type: BenefitType;
  /**
   * Rate in the unit implied by `type`: a percentage for cashback/discount, or
   * points/miles earned per ₹100 spent for reward_points/miles. Use
   * `effectiveRatePct` from lib/rewardValue to compare across types.
   */
  value: number;
  /**
   * Rupees the accrual in `value` is quoted per, for reward_points/miles.
   * Defaults to 100. Axis quotes many cards per ₹200 ("12 EDGE points per
   * ₹200") — half the rate of the same number per ₹100.
   */
  perInr?: number;
  description?: string;
  conditions?: string;
  /** Monthly ceiling on the reward, in ₹. `null`/absent = not published. */
  capPerMonthInr?: number | null;
  /** Yearly ceiling on the reward, in ₹. `null`/absent = not published. */
  capPerYearInr?: number | null;
  /** Minimum single-transaction spend to qualify, in ₹. */
  minTxnInr?: number | null;
}

export interface Perk {
  category: string;
  title: string;
  description?: string;
}

export interface FeeItem {
  /**
   * `null` means "not published / unknown" — distinct from `0`, which is a
   * positive claim that the charge is nil. Never render `null` as free.
   */
  value: number | null;
  type: 'fixed' | 'percentage';
  description?: string;
}

/** Spend-based annual fee waiver. */
export interface FeeWaiver {
  /** Annual spend needed for the fee to be reversed, in ₹. */
  minAnnualSpendInr: number | null;
  description?: string;
}

export interface FeesAndCharges {
  annual: FeeItem;
  joining: FeeItem;
  cashWithdrawal: FeeItem;
  forex: FeeItem;
  annualFeeWaiver?: FeeWaiver;
  educationTransaction?: FeeItem;
  walletLoad?: FeeItem;
  utilityBillPayment?: FeeItem;
  rentTransaction?: FeeItem;
  fuelTransaction?: FeeItem;
  other?: FeeItem;
}

export interface LoungeItem {
  quantity: number;
  precondition: string;
}
export interface Lounge {
  domestic?: LoungeItem
  international?: LoungeItem
}

/**
 * `pending` cards carry only identity + source URL and are excluded from the
 * app until the scraper fills in benefits and fees.
 */
export type CardStatus = 'published' | 'pending';

/** One open dataset a card's data (partly) comes from. */
export interface OpenDataSource {
  name: string;
  url: string;
  license: string;
  /** Date of the dataset snapshot the values were read from (YYYY-MM-DD). */
  snapshot: string;
}

/**
 * Provenance for values imported from open datasets (scripts/import-open-data.ts).
 * Bank-sourced values always win; this only records what the import wrote.
 */
export interface OpenDataProvenance {
  sources: OpenDataSource[];
  /** Field → value the import wrote, so a refresh never overwrites a later bank-sourced edit. */
  filled?: Record<string, number>;
  /** `link` is the bank's card index, not this card's own page — the scraper must skip it. */
  placeholderLink?: boolean;
  /**
   * Last comparison of our fees/rates against open data: the dataset snapshot
   * date, how many fields matched, and which disagreed (ours kept).
   */
  crossCheck?: { date: string; agreed: number; conflicts: string[] };
}

export interface CreditCard {
  name: string;
  bankName: Bank;
  benefits: Benefit[];
  perks?: Perk[];
  feesAndCharges: FeesAndCharges;
  description?: string;
  cardType: CardType;
  networks?: CardNetwork[];
  link: string;
  lounge?: Lounge;
  updatedAt?: string;
  dataSource?: 'manual' | 'scraped' | 'open-data';
  openData?: OpenDataProvenance;
  status?: CardStatus;
}

export { CATEGORIES, type Category } from '@/lib/categories';
