import type { PracticeMode, SrsRating } from '@/types/srs';
import type { PracticeFormat } from '@/composables/usePracticePreferences';

export interface RevisitWord {
    word: string;
    reading: string | null;
    meaning: string;
}

export interface PracticeResult {
    deckId: string;
    deckTitle: string;
    reviewed: number;
    correct: number;
    streak: number;
    timeMs: number;
    counts: Record<SrsRating, number>;
    revisit: RevisitWord[];
    mode: PracticeMode;
    format: PracticeFormat;
    /** SRS: new cards still waiting after this round (what "+N" adds). */
    newLeft: number;
    nextDueAt: string | null;
}

export interface PracticeResultSummary extends Pick<
    PracticeResult,
    'reviewed' | 'correct' | 'timeMs'
> {
    timestamp: number;
}
