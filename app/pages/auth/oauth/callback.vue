<template>
    <div
        class="w-full max-w-md rounded-3xl border border-line-strong bg-bg-surface p-8 text-center shadow-soft-elevation"
    >
        <div class="flex flex-col items-center gap-4">
            <SharedBrandMark />
            <UiSpinner size="lg" class="text-brand-bright" />
            <p class="text-body text-brand-muted">{{ t('oauth.signingIn') }}</p>
        </div>
    </div>
</template>

<script setup lang="ts">
import { useAuth, useT } from '#imports';
import { takeReturnTo } from '@/utils/returnTo';

definePageMeta({ layout: 'auth' });

const route = useRoute();
const { oauthExchange, store } = useAuth();
const { t } = useT();

useSeo({ title: t('seo.loginTitle'), description: t('seo.appDesc'), noindex: true });

onMounted(async () => {
    const code = typeof route.query.code === 'string' ? route.query.code : '';
    // The one-time code must not ride along on analytics events as $current_url.
    window.history.replaceState(window.history.state, '', window.location.pathname);
    if (!code) {
        await navigateTo('/auth/oauth/error?reason=missing_code');
        return;
    }
    const result = await oauthExchange.execute(code);
    if (result) {
        // Profile setup only for a genuinely new account (server `onboarded`),
        // never for a returning Google user who simply has no username yet.
        await navigateTo(store.needsProfileSetup ? '/onboarding' : takeReturnTo());
        return;
    }
    const reason = oauthExchange.error.value?.code ?? 'exchange_failed';
    await navigateTo(`/auth/oauth/error?reason=${encodeURIComponent(reason)}`);
});
</script>
