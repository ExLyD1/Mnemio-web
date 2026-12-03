<template>
    <div
        class="w-full max-w-md rounded-3xl border border-line-strong bg-bg-surface p-8 shadow-soft-elevation"
    >
        <div class="mb-6 flex flex-col items-center gap-2 text-center">
            <SharedBrandMark />
            <p class="text-small text-brand-muted">{{ t('auth.welcomeSubtitle') }}</p>
        </div>
        <p
            v-if="route.query.reason === 'session_expired'"
            class="mb-4 text-body text-cream"
            role="status"
        >
            {{ apiErrorText({ code: 'AUTH_INVALID_REFRESH' }) }}
        </p>
        <LoginAuthForm
            v-if="step === 'auth'"
            :initial-tab="initialTab"
            :loading="
                login.loading.value || register.loading.value || requestEmailCode.loading.value
            "
            @submit="onAuthSubmit"
        />
        <LoginRegisterEmail
            v-else-if="step === 'verify'"
            :email="data.email"
            :loading="verifyEmail.loading.value"
            @submit="onOtpSubmit"
            @resend="onResend"
        />

        <p class="mt-5 text-center text-small text-brand-muted">
            {{ t('auth.legalPrefix') }}
            <NuxtLink to="/terms" class="text-accent hover:underline">{{
                t('auth.termsLink')
            }}</NuxtLink
            >,
            <br />
            <NuxtLink to="/privacy" class="text-accent hover:underline">{{
                t('auth.privacyLink')
            }}</NuxtLink>
        </p>
    </div>
</template>

<script setup lang="ts">
import { useAuth, useAuthStore, useToast, useT, useApiError } from '#imports';
import { setRemember } from '@/utils/authToken';
import { rememberReturnTo, takeReturnTo } from '@/utils/returnTo';
import { useAnalytics } from '@/composables/useAnalytics';

definePageMeta({ layout: 'auth' });

const route = useRoute();
const authStore = useAuthStore();
const { login, register, requestEmailCode, verifyEmail, resendOtp } = useAuth();
const toast = useToast();
const { t } = useT();
const { apiErrorText } = useApiError();
const analytics = useAnalytics();

useSeo({ title: t('seo.loginTitle'), description: t('seo.loginDesc'), noindex: true });

type Tab = 'register' | 'login';

const step = ref<'auth' | 'verify'>('auth');
const data = reactive<{ email: string; password: string }>({
    email: '',
    password: '',
});
const initialTab = route.query.tab === 'register' ? 'register' : ('login' as const);

// Remember where the user was headed (set by the auth middleware) so OAuth and
// the multi-step email flow can return them there after sign-in.
onMounted(() => rememberReturnTo(route.query.next));

// The boot-time hydrate() can restore a session from the refresh cookie after
// the route guard already sent the visitor here — don't leave a signed-in
// user sitting on the login form.
// Only for that boot-time restore — once the user submits the form, the
// submit handlers own the navigation (finishAuth), so this must not race them.
let userActed = false;
let codeFlow = false;
watch(
    () => authStore.isAuthenticated,
    (authed) => {
        if (authed && !userActed && step.value === 'auth') {
            finishAuth();
        }
    },
    { immediate: true },
);

// Same rule as the Google callback: profile setup (/onboarding) only for a
// genuinely new account; it returns to the remembered target when done.
async function finishAuth() {
    await navigateTo(authStore.needsProfileSetup ? '/onboarding' : takeReturnTo());
}

async function onAuthSubmit(payload: {
    email: string;
    password: string;
    activeTab: Tab;
    rememberMe: boolean;
    method: 'code' | 'password';
}) {
    userActed = true;
    data.email = payload.email;
    data.password = payload.password;

    // Default path, both tabs: one emailed code signs up a new email or signs in
    // an existing one. No password; works inside Threads / Instagram browsers.
    if (payload.method === 'code') {
        codeFlow = true;
        const sent = await requestEmailCode.execute(payload.email);
        if (sent) {
            step.value = 'verify';
        } else if (requestEmailCode.error.value) {
            toast.error(apiErrorText(requestEmailCode.error.value));
        }
        return;
    }

    if (payload.activeTab === 'login') {
        setRemember(payload.rememberMe);
        const result = await login.execute(payload.email, payload.password);
        if (result) {
            await finishAuth();
            return;
        }
        const err = login.error.value;
        if (err?.code === 'EMAIL_NOT_VERIFIED') {
            const userId = ((err.details ?? {}) as { userId?: string }).userId ?? null;
            if (userId) {
                authStore.pendingUserId = userId;
                step.value = 'verify';
                toast.info(t('auth.verifyHint', 'Please verify your email.'));
                return;
            }
        }
        if (err) toast.error(apiErrorText(err));
        return;
    }

    const result = await register.execute(payload.email, payload.password);
    if (result) {
        step.value = 'verify';
    } else if (register.error.value) {
        toast.error(apiErrorText(register.error.value));
    }
}

async function onOtpSubmit(payload: { code: string }) {
    const result = await verifyEmail.execute(payload.code);
    if (result) {
        await finishAuth();
    } else if (verifyEmail.error.value) {
        analytics.track('email_verification_failed', {
            error_code: verifyEmail.error.value.code ?? 'unknown',
        });
        toast.error(apiErrorText(verifyEmail.error.value));
    }
}

async function onResend() {
    // resend-otp only serves unverified accounts; the code flow also signs in verified ones.
    const result = codeFlow
        ? await requestEmailCode.execute(data.email)
        : await resendOtp.execute();
    if (result) {
        toast.success(t('auth.otpResent', 'New code sent.'));
    } else if ((codeFlow ? requestEmailCode : resendOtp).error.value) {
        toast.error(apiErrorText((codeFlow ? requestEmailCode : resendOtp).error.value));
    }
}
</script>
