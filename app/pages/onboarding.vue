<template>
    <div class="w-full max-w-lg">
        <div class="rounded-3xl border border-line-strong bg-bg-surface p-7 shadow-soft-elevation">
            <!-- Step 1: one question. -->
            <template v-if="!subject">
                <h1 class="font-display text-h1 text-cream">{{ t('onboarding.goalTitle') }}</h1>
                <p class="mt-1 text-body text-cream-dim">{{ t('onboarding.goalSubtitle') }}</p>
                <div class="mt-6 flex flex-wrap gap-2">
                    <button
                        v-for="s in GOAL_SUBJECTS"
                        :key="s"
                        type="button"
                        class="rounded-full border border-line-strong px-4 py-2 text-small font-semibold text-cream transition-colors hover:border-brand-bright hover:bg-brand hover:text-on-color"
                        @click="choose(s)"
                    >
                        {{ subjectLabel(t, s) }}
                    </button>
                </div>
            </template>

            <!-- Step 2: start right away — a ready deck, or one made with AI. -->
            <template v-else>
                <button
                    type="button"
                    class="mb-3 text-small text-brand-muted hover:text-cream"
                    @click="subject = null"
                >
                    ← {{ subjectLabel(t, subject) }}
                </button>
                <h1 class="font-display text-h1 text-cream">{{ t('onboarding.startTitle') }}</h1>

                <div v-if="loadingDecks" class="mt-5 flex justify-center py-6">
                    <UiSpinner />
                </div>
                <ul v-else-if="starters.length" class="mt-5 flex flex-col gap-3">
                    <li v-for="deck in starters" :key="deck.id">
                        <button
                            type="button"
                            :disabled="busy"
                            class="flex w-full items-center justify-between gap-3 rounded-2xl border border-line bg-bg-deep p-4 text-left transition-colors hover:border-brand-bright disabled:opacity-60"
                            @click="startWith(deck)"
                        >
                            <span class="min-w-0">
                                <span class="block truncate font-semibold text-cream">{{
                                    deck.title
                                }}</span>
                                <span class="text-small text-brand-muted">{{
                                    t('deck.cardCount', deck.cardCount)
                                }}</span>
                            </span>
                            <span class="shrink-0 text-small font-semibold text-brand-bright">
                                {{ t('onboarding.startDeck') }} →
                            </span>
                        </button>
                    </li>
                </ul>

                <form
                    class="mt-5 flex flex-col gap-3 rounded-2xl border border-dashed border-line-strong p-4"
                    @submit.prevent="createWithAi"
                >
                    <p class="font-semibold text-cream">✨ {{ t('onboarding.aiTitle') }}</p>
                    <UiInputField
                        v-model="topic"
                        :label="t('onboarding.aiLabel')"
                        :placeholder="
                            t(
                                `onboarding.aiPlaceholder.${subject}`,
                                t('onboarding.aiPlaceholder.other'),
                            )
                        "
                    />
                    <UiButton
                        type="submit"
                        :variant="starters.length ? 'ghost' : 'primary'"
                        :disabled="busy || topic.trim().length < 2"
                    >
                        {{ t('onboarding.aiCreate') }}
                    </UiButton>
                </form>
            </template>
        </div>
        <button
            type="button"
            class="mx-auto mt-4 block text-small text-brand-muted hover:text-cream"
            @click="skip"
        >
            {{ t('onboarding.skip') }}
        </button>
    </div>
</template>

<script setup lang="ts">
import { useAuthStore, useToast, useT } from '#imports';
import { usePreferencesStore } from '@/stores/preferences';
import { useAnalytics } from '@/composables/useAnalytics';
import { useAppLocale } from '@/composables/useAppLocale';
import { useApiError } from '@/composables/useApiError';
import { listPublicDecks } from '@/api/publicDiscover';
import { copyDeck } from '@/api/discover';
import { subjectLabel, type Subject } from '@/utils/subjects';
import { GOAL_SUBJECTS, takeLearningGoal } from '@/utils/learningGoal';
import type { DeckWithAuthor } from '@/types/deck';

definePageMeta({
    layout: 'auth',
    // First run only (auth hydrate runs before routing): anyone else goes straight in.
    middleware: () => {
        if (!useAuthStore().needsProfileSetup) {
            return navigateTo('/dashboard', { replace: true });
        }
    },
});

const auth = useAuthStore();
const prefs = usePreferencesStore();
const toast = useToast();
const { t } = useT();
const { apiErrorText } = useApiError();
const analytics = useAnalytics();
const { current: appLocale } = useAppLocale();

useSeo({ title: t('seo.onboardingTitle'), description: t('seo.appDesc'), noindex: true });

const FIRST_ROUND = 5;
const subject = ref<Subject | null>(null);
const starters = ref<DeckWithAuthor[]>([]);
const loadingDecks = ref(false);
const busy = ref(false);
const topic = ref('');

// Ready decks for the goal: hand-picked (featured) ones, in the user's language first.
const loadStarters = async (s: Subject) => {
    starters.value = [];
    if (s === 'other') return;
    loadingDecks.value = true;
    try {
        const { items } = await listPublicDecks({ subject: s, featured: true });
        starters.value = [...items]
            .sort(
                (a, b) =>
                    Number(b.sourceLanguage === appLocale.value) -
                    Number(a.sourceLanguage === appLocale.value),
            )
            .slice(0, 3);
    } catch {
        // No ready decks: the AI option is still there.
    } finally {
        loadingDecks.value = false;
    }
};

const choose = (s: Subject, source: 'onboarding' | 'landing' = 'onboarding') => {
    subject.value = s;
    topic.value = '';
    analytics.track('learning_goal_selected', { subject: s, source });
    void loadStarters(s);
    // Same defaults the old profile step seeded (AI decks need a native language).
    prefs
        .update({
            interests: [s],
            ...(prefs.nativeLanguage ? {} : { nativeLanguage: appLocale.value }),
            ...(prefs.learningLanguages.length === 0 && appLocale.value !== 'en'
                ? { learningLanguages: ['en'] }
                : {}),
        })
        .catch(() => {});
};

const startWith = async (deck: DeckWithAuthor) => {
    busy.value = true;
    try {
        const copy = await copyDeck(deck.id);
        analytics.track('onboarding_start_chosen', {
            choice: 'starter_deck',
            subject: subject.value ?? 'other',
            deck_id: deck.id,
        });
        auth.markOnboarded();
        await navigateTo(`/study/${copy.id}/flashcard?mode=srs&first=${FIRST_ROUND}`);
    } catch (err) {
        toast.error(apiErrorText(err as { code?: string; message?: string }));
    } finally {
        busy.value = false;
    }
};

const createWithAi = async () => {
    analytics.track('onboarding_start_chosen', {
        choice: 'ai_deck',
        subject: subject.value ?? 'other',
    });
    auth.markOnboarded();
    const native = prefs.nativeLanguage ?? appLocale.value;
    const learning =
        subject.value === 'languages'
            ? (prefs.learningLanguages[0] ?? (native === 'en' ? 'es' : 'en'))
            : native;
    await navigateTo({
        path: '/decks/create',
        query: { ai: '1', topic: topic.value.trim(), from: native, to: learning },
    });
};

const skip = async () => {
    analytics.track('onboarding_start_chosen', {
        choice: 'skip',
        subject: subject.value ?? 'none',
    });
    auth.markOnboarded();
    await navigateTo('/dashboard');
};

onMounted(() => {
    const fromLanding = takeLearningGoal();
    if (fromLanding) choose(fromLanding, 'landing');
});
</script>
