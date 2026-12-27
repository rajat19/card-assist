import { useCallback, useState } from 'react';
import type { SpendProfile } from '@/lib/netValue';

const STORAGE_KEY = 'card-assist:spend-profile';

/** Read once, synchronously, so the first render can already rank by net value. */
export function readStoredProfile(): SpendProfile {
    try {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        if (!stored) return {};
        const parsed: unknown = JSON.parse(stored);
        if (!parsed || typeof parsed !== 'object') return {};
        const clean: SpendProfile = {};
        for (const [category, value] of Object.entries(parsed as Record<string, unknown>)) {
            const amount = Number(value);
            if (Number.isFinite(amount) && amount > 0) clean[category] = amount;
        }
        return clean;
    } catch {
        // Corrupt or unavailable storage is not worth surfacing.
        return {};
    }
}

/**
 * Monthly spend profile, persisted locally so a returning visitor keeps their
 * ranking. Nothing leaves the browser.
 */
export function useSpendProfile() {
    const [profile, setProfile] = useState<SpendProfile>(readStoredProfile);

    const persist = useCallback((next: SpendProfile) => {
        setProfile(next);
        try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {
            // Private mode / quota — the in-memory profile still works.
        }
    }, []);

    const setCategory = useCallback(
        (category: string, monthlyInr: number) => {
            persist(
                monthlyInr > 0
                    ? { ...profile, [category]: monthlyInr }
                    : Object.fromEntries(Object.entries(profile).filter(([c]) => c !== category)),
            );
        },
        [persist, profile],
    );

    const reset = useCallback(() => persist({}), [persist]);

    return { profile, setCategory, setProfile: persist, reset };
}
