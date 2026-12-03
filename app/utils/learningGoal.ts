import { isSubject, type Subject } from '@/utils/subjects';

// The landing page's "What do you want to learn?" answer, carried through
// sign-up so onboarding doesn't ask twice.
const KEY = 'mnemio_learning_goal';

export const saveLearningGoal = (subject: Subject) => {
    try {
        localStorage.setItem(KEY, subject);
    } catch {
        // Private mode: onboarding just asks again.
    }
};

export const takeLearningGoal = (): Subject | null => {
    try {
        const value = localStorage.getItem(KEY);
        localStorage.removeItem(KEY);
        return isSubject(value) ? value : null;
    } catch {
        return null;
    }
};

/** The subjects offered as goals, in the order people pick them most. */
export const GOAL_SUBJECTS: Subject[] = [
    'languages',
    'test-prep',
    'medicine',
    'science',
    'math',
    'technology',
    'business',
    'law',
    'humanities',
    'social',
    'arts',
    'other',
];
