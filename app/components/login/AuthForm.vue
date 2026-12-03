<template>
    <form class="max-w-[500px] w-full" novalidate @submit="onSubmit">
        <UiTabs v-model="activeTab" :tabs="tabs" class="mb-[32px]" />

        <div class="text-cream">
            <!-- Google refuses sign-in inside social apps' browsers: say so, put email first. -->
            <div
                v-if="inApp"
                role="note"
                class="mb-[24px] flex flex-col gap-3 rounded-2xl border border-warn/50 bg-bg-surface p-4 text-small"
            >
                <p>{{ t('auth.inAppBrowser') }}</p>
                <div class="flex flex-wrap gap-2">
                    <a
                        v-if="browserUrl"
                        :href="browserUrl"
                        class="rounded-full bg-brand px-4 py-2 font-semibold text-on-color"
                        @click="trackEscape('open_browser')"
                        >{{ t('auth.openInBrowser') }}</a
                    >
                    <!-- iOS: x-safari-https doesn't work in every app, so copying stays as a fallback. -->
                    <button
                        v-if="!isAndroid"
                        type="button"
                        class="rounded-full bg-brand px-4 py-2 font-semibold text-on-color"
                        @click="copyLink"
                    >
                        {{ t('auth.copyLink') }}
                    </button>
                </div>
            </div>
            <!-- Social buttons -->
            <div v-if="!inApp" class="mb-[28px] flex gap-3">
                <button
                    v-for="social in socials"
                    :key="social.label"
                    type="button"
                    :disabled="!social.enabled || (social.provider === 'google' && googleBusy)"
                    :aria-label="
                        social.enabled
                            ? social.label
                            : `${social.label} — ${t('auth.socialComingSoon')}`
                    "
                    :title="social.enabled ? undefined : t('auth.socialComingSoon')"
                    class="flex size-12 items-center justify-center rounded-full bg-neutral-0 shadow-sm transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:opacity-40"
                    @click="onSocial(social)"
                >
                    <img :src="social.icon" :alt="social.label" class="size-5" />
                </button>
            </div>

            <div class="flex flex-col gap-[20px]">
                <p class="text-small text-brand-muted">
                    {{
                        t(
                            activeTab === 'login'
                                ? 'auth.orLoginWithEmail'
                                : 'auth.orRegisterWithEmail',
                        )
                    }}
                </p>

                <div>
                    <UiInputField
                        v-model="email"
                        :label="t('auth.emailLabel')"
                        type="email"
                        :placeholder="t('auth.emailPlaceholder')"
                    >
                        <template #suffix>
                            <Check
                                class="size-4 transition-opacity"
                                :class="isEmailValid ? 'opacity-100' : 'opacity-0'"
                            />
                        </template>
                    </UiInputField>
                    <p v-if="emailError" class="mt-1.5 text-small text-error" aria-live="polite">
                        {{ t(emailError) }}
                    </p>
                </div>

                <div v-if="usePassword">
                    <UiInputField
                        v-model="password"
                        :label="t('auth.passwordLabel')"
                        type="password"
                        placeholder="••••••••"
                    >
                        <template #suffix>
                            <Check
                                class="size-4 transition-opacity"
                                :class="isPasswordValid ? 'opacity-100' : 'opacity-0'"
                            />
                        </template>
                    </UiInputField>
                    <p class="mt-1.5 min-h-[20px] text-small" aria-live="polite">
                        <span v-if="passwordError" class="text-error">{{ t(passwordError) }}</span>
                        <span v-else-if="activeTab === 'register'">{{
                            t('auth.passwordHint')
                        }}</span>
                    </p>
                </div>
            </div>

            <UiButton
                type="submit"
                variant="primary"
                class="mt-[32px] w-full rounded-xl text-body font-bold"
                :disabled="loading"
            >
                <UiSpinner v-if="loading" size="sm" class="mr-2" />
                {{ t(usePassword ? 'auth.tabLogin' : 'auth.sendCode') }}
            </UiButton>
            <p v-if="!usePassword" class="mt-3 text-center text-small text-brand-muted">
                {{ t('auth.codeHint') }}
            </p>
            <button
                v-if="activeTab === 'login'"
                type="button"
                class="mt-3 w-full text-center text-small text-brand-muted underline-offset-4 hover:text-cream hover:underline"
                @click="usePassword = !usePassword"
            >
                {{ t(usePassword ? 'auth.useCode' : 'auth.usePassword') }}
            </button>

            <label
                v-if="activeTab === 'login' && usePassword"
                class="mt-4 flex cursor-pointer items-center gap-2 text-small text-brand-muted"
            >
                <input v-model="rememberMe" type="checkbox" class="accent-brand" />
                {{ t('auth.stayLoggedIn') }}
            </label>
        </div>
    </form>
</template>

<script setup lang="ts">
import { Check } from 'lucide-vue-next';
import { useForm, useField } from 'vee-validate';
import { emailOnlySchema, loginSchema } from '@/schemas/auth';
import { toFormValidator } from '@/utils/zodValidator';
import { useT } from '@/composables/useT';
import { useAnalytics } from '@/composables/useAnalytics';
import { detectInAppBrowser, openInBrowserUrl, type InAppBrowser } from '@/utils/inAppBrowser';

const { t } = useT();
const toast = useToast();
const route = useRoute();
const analytics = useAnalytics();

// Where the registration intent came from (e.g. a discover deck copy redirect).
const entryPoint = () => String(route.query.from ?? route.query.intent ?? 'login_page');

const props = withDefaults(
    defineProps<{ initialTab?: 'register' | 'login'; loading?: boolean }>(),
    { loading: false },
);

const emit = defineEmits<{
    submit: [
        {
            email: string;
            password: string;
            activeTab: 'register' | 'login';
            rememberMe: boolean;
            method: 'code' | 'password';
        },
    ];
}>();

const activeTab = ref<'register' | 'login'>(props.initialTab ?? 'register');

// Client-only (the login page is SSR'd): detect after mount to avoid a hydration mismatch.
const inApp = ref<InAppBrowser | null>(null);
const browserUrl = ref<string | null>(null);
const isAndroid = ref(false);
onMounted(() => {
    inApp.value = detectInAppBrowser(navigator.userAgent);
    if (inApp.value) {
        isAndroid.value = /Android/i.test(navigator.userAgent);
        browserUrl.value = openInBrowserUrl(window.location.href, navigator.userAgent);
        analytics.track('in_app_browser_banner_shown', { app: inApp.value });
    }
});
const trackEscape = (action: 'open_browser' | 'copy_link') =>
    analytics.track('in_app_browser_escape', { app: inApp.value ?? 'unknown', action });
const copyLink = async () => {
    trackEscape('copy_link');
    try {
        await navigator.clipboard.writeText(window.location.href);
        toast.success(t('auth.linkCopied'));
    } catch {
        toast.info(window.location.href);
    }
};
const rememberMe = ref(true);

// Email code by default (works everywhere, no password to invent); existing
// users can still sign in with their password from the Log in tab.
const usePassword = ref(false);
const schema = computed(() => toFormValidator(usePassword.value ? loginSchema : emailOnlySchema));

const { handleSubmit, resetForm } = useForm<{ email: string; password?: string }>({
    validationSchema: schema,
    initialValues: { email: '', password: '' },
});

const { value: email, errorMessage: emailError } = useField<string>('email');
const { value: password, errorMessage: passwordError } = useField<string>('password');

const isEmailValid = computed(() => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value ?? ''));
const isPasswordValid = computed(() => (password.value?.length ?? 0) >= 8);

watch(activeTab, (tab) => {
    if (tab === 'register') usePassword.value = false;
    resetForm();
});

const onSubmit = handleSubmit((values) => {
    // Login is its own event, so the signup funnel counts only new accounts.
    analytics.track(activeTab.value === 'register' ? 'signup_started' : 'login_started', {
        method: 'email',
        entry_point: entryPoint(),
    });
    emit('submit', {
        email: values.email,
        password: usePassword.value ? (values.password ?? '') : '',
        activeTab: activeTab.value,
        rememberMe: rememberMe.value,
        method: usePassword.value ? 'password' : 'code',
    });
});

const tabs = computed(() => [
    { key: 'register', label: t('auth.tabRegister') },
    { key: 'login', label: t('auth.tabLogin') },
]);

// Only Google ships at MVP (see docs/api-contract.md). Apple/Facebook stay
// visible but disabled until their backends exist.
interface Social {
    label: string;
    icon: string;
    provider: 'apple' | 'facebook' | 'google';
    enabled: boolean;
}

const socials: Social[] = [
    { label: 'Apple', icon: '/images/shared/social/apple.svg', provider: 'apple', enabled: false },
    {
        label: 'Facebook',
        icon: '/images/shared/social/facebook.svg',
        provider: 'facebook',
        enabled: false,
    },
    {
        label: 'Google',
        icon: '/images/shared/social/google.svg',
        provider: 'google',
        enabled: true,
    },
];

const config = useRuntimeConfig();
const googleBusy = ref(false);

// OAuth initiation must hit the backend ORIGIN directly — NOT the same-origin /api
// proxy, which follows the backend's 302 to Google and serves Google's HTML under our
// origin (breaks CSP/CORS, so the Google form's JS never runs). When NUXT_PUBLIC_OAUTH_BASE
// is set we navigate cross-origin straight to the backend, so its 302 → Google is a real
// browser redirect. Falls back to apiBase / same-origin only for local/unconfigured setups.
const oauthBase = computed(() => String(config.public.oauthBase || config.public.apiBase || ''));

const onSocial = async (social: Social) => {
    if (!social.enabled || social.provider !== 'google' || googleBusy.value) {
        return;
    }
    analytics.track(activeTab.value === 'register' ? 'signup_started' : 'login_started', {
        method: 'google',
        entry_point: entryPoint(),
    });
    const base = oauthBase.value;
    // returnOrigin tells the backend which frontend to redirect back to once
    // the OAuth round-trip completes (dev.mnemio.xyz, mnemio.xyz, localhost,
    // whatever this page's own origin actually is) instead of it always
    // falling back to the backend's single configured WEB_URL. The backend
    // validates this against its WEB_URLS allowlist and ignores it if it's
    // not on there, so there's nothing unsafe about always sending it.
    const returnOrigin = encodeURIComponent(window.location.origin);
    const url = `${base}/api/v1/auth/oauth/google?returnOrigin=${returnOrigin}`;

    // Cross-origin (configured backend) → go straight there; a CORS pre-flight probe
    // would be blocked and is pointless.
    if (base) {
        window.location.assign(url);
        return;
    }

    // Same-origin fallback (local dev): probe so an unconfigured server shows the
    // friendly /auth/oauth/error page instead of dumping raw JSON.
    googleBusy.value = true;
    try {
        const res = await fetch(url, { method: 'GET', credentials: 'include', redirect: 'manual' });
        if (res.type === 'opaqueredirect' || res.status === 0 || res.ok) {
            window.location.assign(url);
            return;
        }
        let code = 'exchange_failed';
        try {
            const j = (await res.json()) as { code?: string };
            if (j.code) {
                code = j.code;
            }
        } catch {
            // non-JSON body; keep the default reason
        }
        await navigateTo(`/auth/oauth/error?reason=${encodeURIComponent(code)}`);
    } catch {
        window.location.assign(url);
    } finally {
        googleBusy.value = false;
    }
};
</script>
