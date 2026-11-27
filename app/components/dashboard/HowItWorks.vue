<template>
    <UiModal
        :model-value="open"
        :title="t('howItWorks.label')"
        size="sm"
        :close-on-backdrop="false"
        @update:model-value="(v: boolean) => !v && skip()"
    >
        <div class="flex flex-col items-center gap-4 py-2 text-center" aria-live="polite">
            <div
                class="grid size-14 place-items-center rounded-2xl bg-brand-bright/15 text-brand-bright"
            >
                <component :is="current.icon" class="size-7" aria-hidden="true" />
            </div>
            <p class="text-eyebrow text-brand-muted">{{ stepLabel }}</p>
            <h3 class="font-display text-h2 text-cream">{{ t(current.title) }}</h3>
            <p class="text-body text-brand-muted">{{ t(current.body) }}</p>
            <div class="flex gap-1.5" aria-hidden="true">
                <span
                    v-for="(s, i) in STEPS"
                    :key="s.name"
                    :class="[
                        'h-1.5 rounded-full transition-all',
                        i === index ? 'w-6 bg-brand-bright' : 'w-1.5 bg-brand-pale',
                    ]"
                />
            </div>
        </div>

        <template #footer>
            <div class="flex w-full flex-wrap items-center justify-between gap-2">
                <template v-if="isLast">
                    <UiButton variant="ghost" @click="finish('dashboard')">
                        {{ t('howItWorks.toDashboard') }}
                    </UiButton>
                    <UiButton @click="finish('create_deck')">
                        {{ t('howItWorks.createDeck') }}
                    </UiButton>
                </template>
                <template v-else>
                    <UiButton variant="text" @click="skip">{{ t('howItWorks.skip') }}</UiButton>
                    <UiButton @click="next">{{ t('howItWorks.next') }}</UiButton>
                </template>
            </div>
        </template>
    </UiModal>
</template>

<script setup lang="ts">
/**
 * First-run "how it works": 3 slides, shown on the dashboard while the server
 * says the user is not onboarded. Finishing or skipping marks them onboarded,
 * so it never shows again (on any device).
 */
import { PenLine, Repeat, Sparkles } from 'lucide-vue-next';
import { useAuthStore, useT } from '#imports';
import { useAnalytics } from '@/composables/useAnalytics';

const STEPS = [
    {
        name: 'add_words',
        icon: PenLine,
        title: 'howItWorks.wordsTitle',
        body: 'howItWorks.wordsBody',
    },
    {
        name: 'ai_builds_deck',
        icon: Sparkles,
        title: 'howItWorks.aiTitle',
        body: 'howItWorks.aiBody',
    },
    {
        name: 'practice_srs',
        icon: Repeat,
        title: 'howItWorks.practiceTitle',
        body: 'howItWorks.practiceBody',
    },
] as const;

const auth = useAuthStore();
const analytics = useAnalytics();
const { t } = useT();

const index = ref(0);
const open = computed(() => !!auth.user && !auth.user.onboarded);
const current = computed(() => STEPS[index.value] ?? STEPS[0]);
const isLast = computed(() => index.value === STEPS.length - 1);
const stepLabel = computed(() =>
    t('howItWorks.stepOf')
        .replace('{i}', String(index.value + 1))
        .replace('{n}', String(STEPS.length)),
);

const stepProps = () => ({
    step_name: current.value.name,
    step_index: index.value + 1,
    total_steps: STEPS.length,
});

// Once per slide per mount — re-renders and watcher re-runs can't double-count.
const viewed = new Set<number>();
watch(
    [open, index],
    ([isOpen, i]) => {
        if (isOpen && !viewed.has(i)) {
            viewed.add(i);
            analytics.track('onboarding_step_viewed', stepProps());
        }
    },
    { immediate: true },
);

const next = () => {
    analytics.track('onboarding_step_completed', stepProps());
    index.value += 1;
};

const skip = () => {
    if (!open.value) {
        return;
    }
    analytics.track('onboarding_skipped', stepProps());
    auth.markOnboarded();
};

const finish = async (cta: 'create_deck' | 'dashboard') => {
    analytics.track('onboarding_step_completed', stepProps());
    analytics.track('onboarding_completed', { cta });
    auth.markOnboarded();
    if (cta === 'create_deck') {
        await navigateTo('/decks/create');
    }
};
</script>
