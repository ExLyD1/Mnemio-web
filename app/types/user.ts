import type { PracticeMode } from '@/types/srs';
import type { Mascot, Palette } from '@/types/mimi';

export interface User {
    id: string;
    email: string;
    displayName: string | null;
    username: string | null;
    birthday: string | null;
    avatarUrl: string | null;
    xp: number;
    /** false = genuinely new user (first-run not finished or skipped). */
    onboarded: boolean;
    createdAt: string;
}

export interface ProfileDetails {
    fullName: string;
    username: string;
    birthday: string;
}

/** Partial profile patch — `PATCH /users/me` accepts any subset (≥1 field). */
export type ProfileUpdate = Partial<ProfileDetails> & {
    /** Only `null` is accepted — removes the profile photo. */
    avatarUrl?: null;
    /** Only `true`: first-run finished or skipped. */
    onboarded?: true;
};

export interface Preference {
    mascot: Mascot;
    palette: Palette;
    defaultStudyMode: PracticeMode | null;
    interests: string[];
    goal: string | null;
    nativeLanguage: string | null;
    learningLanguages: string[];
    avatarHue: number | null;
    mimiPlacement: 'left' | 'right' | null;
    favorites: string[];
    updatedAt: string;
}

export type PreferenceInput = Partial<Omit<Preference, 'updatedAt'>>;
