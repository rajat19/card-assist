import { getBankColor, getBankIcon } from '@/data/bankIcons';

/** "Kotak Mahindra Bank" → "KM", "Bank of Baroda" → "BB", "SBI Bank" → "SB". */
function monogram(bankName: string): string {
    const words = bankName.split(/\s+/).filter((w) => !/^(of|the)$/i.test(w));
    return words.slice(0, 2).map((w) => w[0]).join('').toUpperCase();
}

/**
 * The bank's logo, or a monogram in its brand colour when we have no logo file,
 * so a missing asset never leaves a blank gap.
 */
const BankLogo = ({ bankName, className = 'h-7 w-7' }: { bankName: string; className?: string }) => {
    const icon = getBankIcon(bankName);
    if (icon) return <img src={icon} alt="" aria-hidden className={`${className} object-contain`} />;

    const { accent } = getBankColor(bankName);
    return (
        <span
            aria-hidden
            className={`${className} inline-flex shrink-0 items-center justify-center rounded-md text-[0.6rem] font-bold text-white leading-none`}
            style={{ background: accent }}
        >
            {monogram(bankName)}
        </span>
    );
};

export default BankLogo;
