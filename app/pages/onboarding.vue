<template>
    <div class="w-full max-w-lg">
        <div class="mb-4 flex items-center justify-center gap-2">
            <span
                v-for="s in 2"
                :key="s"
                :class="[
                    'h-1.5 rounded-full transition-all',
                    s - 1 === step
                        ? 'w-8 bg-lavender'
                        : s - 1 < step
                          ? 'w-8 bg-brand'
                          : 'w-4 bg-line',
                ]"
            />
        </div>
        <p class="mb-4 text-center text-small text-brand-muted">
            {{ t('onboarding.stepOf').replace('{i}', String(step + 1)) }}
        </p>

        <div class="rounded-3xl border border-line-strong bg-bg-surface p-8 shadow-soft-elevation">
            <template v-if="step === 0">
                <h1 class="font-display text-h1 text-cream">{{ t('onboarding.profileTitle') }}</h1>
                <p class="mt-1 text-body text-cream-dim">
                    {{ t('onboarding.profileSubtitle') }}
                </p>

                <div class="mt-6">
                    <span class="mb-2 block text-small text-brand-muted">{{
                        t('onboarding.avatar')
                    }}</span>
                    <div class="flex items-center gap-4">
                        <UiAvatar :name="fullName || 'You'" :hue="hue" :size="56" />
                        <div class="flex gap-2">
                            <button
                                v-for="h in HUES"
                                :key="h"
                                type="button"
                                :class="[
                                    'size-8 rounded-full border-2 transition-colors',
                                    hue === h ? 'border-cream' : 'border-transparent',
                                ]"
                                :style="{ background: `hsl(${h} 42% 42%)` }"
                                :aria-label="t('onboarding.avatarColour').replace('{h}', String(h))"
                                @click="hue = h"
                            />
                        </div>
                    </div>
                </div>

                <div class="mt-5">
                    <UiInputField
                        v-model="fullName"
                        :label="t('onboarding.fullName')"
                        :placeholder="t('onboarding.fullNamePlaceholder')"
                    />
                </div>
                <div class="mt-4">
                    <UiInputField
                        v-model="username"
                        :label="t('onboarding.username')"
                        :placeholder="t('onboarding.usernamePlaceholder')"
                        autocapitalize="none"
                        autocomplete="username"
                        spellcheck="false"
                        @blur="usernameTouched = true"
                    />
                    <!-- Checked live, before the user can leave step 1: a wrong
                         character (e.g. Cyrillic) is flagged as soon as it's
                         typed; "too short" waits until the field loses focus. -->
                    <p
                        v-if="usernameInlineError"
                        class="mt-1 px-1 text-small text-error"
                        aria-live="polite"
                    >
                        {{ usernameInlineError }}
                    </p>
                    <p v-else class="mt-1 px-1 text-small text-brand-muted">
                        {{ t('username.hint') }}
                    </p>
                </div>
                <div class="mt-4">
                    <span class="mb-1 block text-small text-brand-muted">{{
                        t('onboarding.birthday')
                    }}</span>
                    <input
                        v-model="birthday"
                        type="date"
                        :min="minBirthday"
                        :max="maxBirthday"
                        class="w-full rounded-xl border border-brand-muted bg-transparent px-4 py-2.5 text-body text-brand-pale outline-none focus:border-brand-bright"
                    />
                </div>

                <div class="mt-7 flex justify-end">
                    <UiButton variant="primary" @click="goStep2">{{
                        t('common.continue')
                    }}</UiButton>
                </div>
            </template>

            <template v-else>
                <h1 class="font-display text-h1 text-cream">{{ t('onboarding.learnTitle') }}</h1>
                <p class="mt-1 text-body text-cream-dim">{{ t('onboarding.learnSubtitle') }}</p>

                <div class="mt-6">
                    <span class="mb-2 block text-small text-brand-muted">{{
                        t('onboarding.interests')
                    }}</span>
                    <div class="flex flex-wrap gap-2">
                        <button
                            v-for="topic in INTERESTS"
                            :key="topic"
                            type="button"
                            :class="[
                                'rounded-full border px-3.5 py-1.5 text-small font-semibold transition-colors',
                                selectedInterests.includes(topic)
                                    ? 'border-brand-bright bg-brand text-on-color'
                                    : 'border-line-strong text-brand-muted hover:text-brand-pale',
                            ]"
                            @click="toggleInterest(topic)"
                        >
                            {{ t('onboarding.interestLabels.' + topic, topic) }}
                        </button>
                    </div>
                </div>

                <div class="mt-6">
                    <span class="mb-2 block text-small text-brand-muted">{{
                        t('onboarding.dailyGoal')
                    }}</span>
                    <UiRadioCards v-model="goal" :options="goalOptions" :columns="3" />
                </div>

                <div class="mt-7 flex justify-between">
                    <UiButton variant="ghost" @click="step = 0">{{ t('common.back') }}</UiButton>
                    <UiButton
                        variant="primary"
                        :disabled="updateProfile.loading.value"
                        @click="finish"
                    >
                        <UiSpinner v-if="updateProfile.loading.value" size="sm" class="mr-2" />
                        {{ t('onboarding.getStarted') }}
                    </UiButton>
                </div>
            </template>
        </div>

        <SharedMimi
            v-if="mimi.message.value"
            :message="mimi.message.value"
            pose="wave"
            placement="left"
            :size="84"
            class="pointer-events-none fixed bottom-6 left-6"
        />
    </div>
</template>

<script setup lang="ts">
import { useAuth, useToast, useT } from '#imports';
import { usePreferencesStore } from '@/stores/preferences';
import { useMimi } from '@/composables/useMimi';
import { useAnalytics } from '@/composables/useAnalytics';
import { useAppLocale } from '@/composables/useAppLocale';
import { usernameErrorKey, usernameIssue } from '@/utils/username';
import { takeReturnTo } from '@/utils/returnTo';

definePageMeta({
    layout: 'auth',
    // Profile setup is for genuinely new accounts only (auth hydrate runs before
    // routing). Back button / typed URL → straight in, before the form renders.
    middleware: () => {
        if (!useAuthStore().needsProfileSetup) {
            return navigateTo('/dashboard', { replace: true });
        }
    },
});

const { updateProfile } = useAuth();
const prefs = usePreferencesStore();
const mimi = useMimi();
const toast = useToast();
const { t } = useT();
const analytics = useAnalytics();

useSeo({ title: t('seo.onboardingTitle'), description: t('seo.appDesc'), noindex: true });

const HUES = [286, 210, 24, 140, 330];
const INTERESTS = [
    'Languages',
    'Science',
    'History',
    'Literature',
    'Medicine',
    'Law',
    'Programming',
    'Geography',
    'Art',
    'Music',
];

const goalOptions = computed(() => [
    { value: 'casual', label: t('onboarding.goalCasual'), note: t('onboarding.goalCasualNote') },
    { value: 'steady', label: t('onboarding.goalSteady'), note: t('onboarding.goalSteadyNote') },
    { value: 'serious', label: t('onboarding.goalSerious'), note: t('onboarding.goalSeriousNote') },
]);

const { current: appLocale } = useAppLocale();
const step = ref(0);
const hue = ref(prefs.avatarHue ?? 286);
const fullName = ref('');
const username = ref('');
const birthday = ref('');
const selectedInterests = ref<string[]>([...prefs.interests]);
const goal = ref(prefs.goal ?? 'steady');

const minBirthday = '1900-01-01';
const maxBirthday = computed(() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 13);
    return d.toISOString().slice(0, 10);
});

const say = (message: string) => {
    mimi.mood.value = 'idle';
    mimi.message.value = message;
};

const usernameTouched = ref(false);
const usernameInlineError = computed(() => {
    if (!username.value) {
        return '';
    }
    const issue = usernameIssue(username.value);
    if (!issue || (issue === 'too_short' && !usernameTouched.value)) {
        return '';
    }
    return t(usernameErrorKey(issue));
});

// On a phone the fixed Mimi bubble sits on top of the Continue / Start
// button. It used to stay there until the step succeeded, so after any
// validation message the button could not be tapped at all — the user was
// stuck ("can't get into the app", QA (2) #4). The bubble is now
// click-through (pointer-events-none) and goes away as soon as the user
// starts fixing the input.
watch([fullName, username, birthday], () => {
    if (mimi.message.value) {
        mimi.clear();
    }
});

const toggleInterest = (topic: string) => {
    selectedInterests.value = selectedInterests.value.includes(topic)
        ? selectedInterests.value.filter((t) => t !== topic)
        : [...selectedInterests.value, topic];
};

const goStep2 = () => {
    if (fullName.value.trim().length < 1) {
        say(t('onboarding.errNeedName'));
        return;
    }
    const issue = usernameIssue(username.value);
    if (issue) {
        usernameTouched.value = true;
        say(t(usernameErrorKey(issue)));
        return;
    }
    if (!birthday.value) {
        say(t('onboarding.errBirthday'));
        return;
    }
    mimi.clear();
    step.value = 1;
};

const finish = async () => {
    if (!selectedInterests.value.length) {
        say(t('onboarding.errInterest'));
        return;
    }
    const result = await updateProfile.execute({
        fullName: fullName.value.trim(),
        username: username.value.trim().toLowerCase(),
        birthday: birthday.value,
    });
    if (!result) {
        const err = updateProfile.error.value;
        // Username problems (taken, or anything the server rejects that the
        // client check missed) belong to step 1 — send the user back there
        // with a localized message instead of a raw English toast on step 2.
        if (err?.code === 'AUTH_USERNAME_TAKEN') {
            step.value = 0;
            say(t(usernameErrorKey('taken')));
            return;
        }
        if (err?.code === 'VALIDATION_ERROR' && /username/i.test(err.message)) {
            step.value = 0;
            say(t(usernameErrorKey('invalid_chars')));
            return;
        }
        toast.error(t('onboarding.errSave'));
        return;
    }
    await prefs
        .update({
            avatarHue: hue.value,
            interests: [...selectedInterests.value],
            goal: goal.value,
            // Onboarding never asks for a native language, so it stayed null
            // and /profile displayed "English" for Ukrainian speakers — and AI
            // decks had no native language to write definitions in
            // (QA (3) #13). Seed it from the interface language the user chose;
            // they can change it in their profile.
            ...(prefs.nativeLanguage ? {} : { nativeLanguage: appLocale.value }),
            // Owner decision: the default learning language is English (the
            // interface language itself was already chosen from the visitor's
            // location — see plugins/04.geo-locale.ts). English speakers keep
            // an empty list; they pick one in their profile.
            ...(prefs.learningLanguages.length === 0 && appLocale.value !== 'en'
                ? { learningLanguages: ['en'] }
                : {}),
        })
        .catch(() => {});
    // Renamed from onboarding_*: those now mean the "how it works" slides.
    analytics.track('profile_setup_completed', {
        interests_count: selectedInterests.value.length,
        goal: goal.value,
    });
    analytics.setUserProps({ daily_goal_tier: goal.value });
    toast.success(t('onboarding.welcome'));
    // Back to where they were headed (e.g. a deck they wanted to copy), else the
    // dashboard, where the "how it works" slides open for a new user.
    await navigateTo(takeReturnTo());
};
</script>
