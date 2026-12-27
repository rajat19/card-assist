import type { CardScore } from '@/lib/cardScore';
import { scoreTone } from '@/lib/cardScore';

const TONE_CLASSES: Record<ReturnType<typeof scoreTone>, string> = {
    great: 'bg-emerald-600 text-white',
    good: 'bg-sky-600 text-white',
    fair: 'bg-amber-500 text-white',
    weak: 'bg-muted text-muted-foreground',
};

/** The 0–100 score, with its breakdown in the tooltip. */
const ScoreBadge = ({ score, size = 'md' }: { score: CardScore; size?: 'md' | 'lg' }) => {
    const breakdown = score.parts.map((p) => `${p.label} ${p.points}/${p.max} — ${p.detail}`).join('\n');
    const note = score.missing.length ? `\n(${score.missing.join(', ')} not listed: half marks)` : '';
    const dims = size === 'lg' ? 'h-12 w-12 text-lg' : 'h-9 w-9 text-sm';
    return (
        <div
            className={`${dims} ${TONE_CLASSES[scoreTone(score.total)]} shrink-0 rounded-full flex flex-col items-center justify-center font-bold leading-none relative z-10`}
            title={`CardAssist score ${score.total}/100\n${breakdown}${note}`}
            aria-label={`Score ${score.total} out of 100`}
        >
            {score.total}
        </div>
    );
};

export default ScoreBadge;
