import type { CreditCard } from '@/types/creditcard';
import { searchCards } from '@/lib/cardSearch';
import { effectiveRatePct } from '@/lib/rewardValue';

/**
 * How many cards to send the model. Ranking quality does not improve by pasting
 * the whole catalogue into the prompt, and cost/latency grow with it — so a
 * deterministic shortlist (keyword match, then best rate) is built first and the
 * model only re-ranks and explains.
 */
const CANDIDATE_LIMIT = 12;

export type AiSuggestResponse = {
    results: { name: string; reason?: string }[];
    reasoning?: string;
    /** False when the model was unavailable and the heuristic ranking was used. */
    usedAi: boolean;
};

/** Cards worth showing the model for this query, best guess first. */
export function shortlistCards(query: string, cards: CreditCard[]): CreditCard[] {
    const matched = searchCards(query, cards);
    const pool = matched.length > 0 ? matched : cards;
    return pool.slice(0, CANDIDATE_LIMIT);
}

/** Deterministic ranking used when the model is unavailable. */
function heuristicRanking(query: string, cards: CreditCard[]): AiSuggestResponse {
    const q = query.toLowerCase();
    const scored = cards
        .map((card) => {
            const relevant = card.benefits.filter(
                (b) =>
                    b.category.toLowerCase().includes(q) ||
                    (b.description?.toLowerCase().includes(q) ?? false),
            );
            const candidates = relevant.length > 0 ? relevant : card.benefits;
            let best: { rate: number; category?: string } = { rate: 0 };
            for (const benefit of candidates) {
                // Compare like with like: 20 points per ₹100 is not 20%.
                const rate = effectiveRatePct(benefit, card);
                if (rate != null && rate > best.rate) best = { rate, category: benefit.category };
            }
            return {
                name: card.name,
                score: best.rate,
                reason:
                    best.rate > 0
                        ? `About ${Math.round(best.rate * 100) / 100}% back on ${best.category ?? 'relevant spends'}`
                        : undefined,
            };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, 5)
        .map(({ name, reason }) => ({ name, reason }));

    return { results: scored, usedAi: false };
}

export async function aiSuggestCards(query: string, cards: CreditCard[]): Promise<AiSuggestResponse> {
    const candidates = shortlistCards(query, cards);

    try {
        // Loaded on demand: the Firebase SDK is a large chunk and most visits
        // never turn AI search on.
        const [{ getAI, getGenerativeModel, GoogleAIBackend }, { getFirebaseApp }] = await Promise.all([
            import('firebase/ai'),
            import('@/lib/firebase'),
        ]);
        const ai = getAI(getFirebaseApp(), { backend: new GoogleAIBackend() });
        const model = getGenerativeModel(ai, { model: 'gemini-2.5-flash' });

        // Only the fields that matter for ranking, with rewards pre-normalised
        // so the model does not have to reason about mixed units.
        const compactCards = candidates.map((c) => ({
            name: c.name,
            bankName: c.bankName,
            cardType: c.cardType,
            description: c.description ?? '',
            annualFeeInr: c.feesAndCharges.annual.value,
            joiningFeeInr: c.feesAndCharges.joining.value,
            annualFeeWaiverInr: c.feesAndCharges.annualFeeWaiver?.minAnnualSpendInr ?? null,
            benefits: c.benefits.map((b) => ({
                category: b.category,
                type: b.type,
                rawValue: b.value,
                effectiveRatePct: effectiveRatePct(b, c),
                capPerMonthInr: b.capPerMonthInr ?? null,
                description: b.description ?? '',
                conditions: b.conditions ?? '',
            })),
            perks: (c.perks ?? []).map((p) => p.title),
            ...(c.lounge ? { lounge: c.lounge } : {}),
        }));

        const systemPrompt = `You are a credit card rewards expert ranking Indian credit cards for a user's query.
Rank on effectiveRatePct (already normalised to a percentage of spend), then on fees and caps.
A null fee means the value is unpublished — never describe it as free.
Return STRICT JSON with keys: results (array of up to 5 objects with keys name and optional reason) and reasoning (short string).`;

        const result = await model.generateContent(
            `${systemPrompt}\n\nQuery: ${query}\nCards: ${JSON.stringify(compactCards)}`,
        );
        const text = result.response.text();
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (!jsonMatch) throw new Error('AI response contained no JSON object');

        const parsed = JSON.parse(jsonMatch[0]);
        const rawResults: unknown[] = Array.isArray(parsed.results)
            ? parsed.results
            : Array.isArray(parsed.rankedCardNames)
                ? parsed.rankedCardNames
                : [];
        if (rawResults.length === 0) throw new Error('AI response contained no ranking');

        const known = new Set(cards.map((c) => c.name));
        const results = rawResults
            .map((r) => {
                if (typeof r === 'string') return { name: r };
                if (r && typeof r === 'object') {
                    const obj = r as Record<string, unknown>;
                    const name = obj.name ?? obj.card ?? obj.title;
                    const reason = obj.reason ?? obj.why ?? obj.explanation;
                    return {
                        name: String(name ?? ''),
                        reason: reason == null ? undefined : String(reason),
                    };
                }
                return { name: '' };
            })
            // Drop hallucinated card names rather than silently losing them later.
            .filter((r) => r.name && known.has(r.name))
            .slice(0, 5);

        if (results.length === 0) throw new Error('AI returned no recognisable card names');

        return {
            results,
            reasoning: typeof parsed.reasoning === 'string' ? parsed.reasoning : undefined,
            usedAi: true,
        };
    } catch (error) {
        console.warn('[card-assist] AI ranking unavailable, using heuristic ranking', error);
        return heuristicRanking(query, candidates);
    }
}
