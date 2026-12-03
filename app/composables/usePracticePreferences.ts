import { usePreferencesStore } from '@/stores/preferences';
import { useAsync } from '@/composables/useAsync';
import type { PracticeMode } from '@/types/srs';
import type { FrontSide } from '@/utils/studyCard';

export type PracticeFormat = 'flashcard' | 'multiple-choice';
const FORMAT_KEY = 'mnemio_study_format';
const FRONT_KEY = 'mnemio_front_side';

/** The front-side setting: a fixed side, or a coin flip per card. */
export type FrontSetting = FrontSide | 'random';

/**
 * Which side of a flashcard shows before flipping. A per-device choice kept in
 * localStorage; shared state so the Profile setting and every open card agree.
 */
export const useFrontSide = () => {
    const side = useState<FrontSetting>('study-front-side', () => {
        const stored = import.meta.client ? localStorage.getItem(FRONT_KEY) : null;
        return stored === 'definition' || stored === 'random' ? stored : 'term';
    });
    const set = (value: FrontSetting) => {
        side.value = value;
        localStorage.setItem(FRONT_KEY, value);
    };
    return { side: readonly(side), set };
};

export const ROUND_SIZES = [5, 10, 20] as const;
export type RoundSize = (typeof ROUND_SIZES)[number];
const ROUND_KEY = 'mnemio_round_new';

/** How many NEW cards one SRS round introduces (reviews are never capped). */
export const useRoundSize = () => {
    const size = useState<RoundSize>('study-round-size', () => {
        const stored = import.meta.client ? Number(localStorage.getItem(ROUND_KEY)) : 0;
        return ROUND_SIZES.find((n) => n === stored) ?? 20;
    });
    const set = (value: RoundSize) => {
        size.value = value;
        localStorage.setItem(ROUND_KEY, String(value));
    };
    return { size: readonly(size), set };
};

export const readPracticeFormat = (): PracticeFormat =>
    import.meta.client && localStorage.getItem(FORMAT_KEY) === 'multiple-choice'
        ? 'multiple-choice'
        : 'flashcard';

export const usePracticePreferences = () => {
    const store = usePreferencesStore();
    return {
        store,
        hydrate: useAsync(store.hydrate),
        update: useAsync(store.update),
        saveFormat: (format: PracticeFormat) => localStorage.setItem(FORMAT_KEY, format),
    };
};

export const resolvePracticeMode = (query: Record<string, unknown>): PracticeMode =>
    query.mode === 'know' || (query.mode !== 'srs' && query.srs === '0') ? 'know' : 'srs';
