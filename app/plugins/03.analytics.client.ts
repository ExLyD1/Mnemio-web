/**
 * Analytics bootstrap (client-only). Runs after 01.auth.client so auth state is
 * hydrated. Resolves the runtime gate and registers the router pageview hook
 * synchronously, then loads the SDK + fires boot events via onNuxtReady so the
 * dynamic import never blocks hydration (an awaited import here breaks the first
 * client-side navigation and leaves pages blank until reload).
 *
 * No product events are fired here except `app_opened`. Everything else lives at
 * its call-site via useAnalytics(). See docs/analytics-implementation-plan.md.
 */
import { useAuthStore } from '@/stores/auth';
import { analyticsState, loadMixpanel } from '@/analytics/client';
import { useAnalytics } from '@/composables/useAnalytics';
import { getAnonId } from '@/utils/anonId';
import { captureAttribution, profilePropsOf, superPropsOf } from '@/utils/attribution';

export default defineNuxtPlugin((nuxtApp) => {
    const config = useRuntimeConfig();
    const { analyticsEnabled, analyticsDebug, mixpanelToken, analyticsCardSampling } =
        config.public as {
            analyticsEnabled: boolean;
            analyticsDebug: boolean;
            mixpanelToken: string;
            analyticsCardSampling: number;
        };

    analyticsState.enabled = Boolean(analyticsEnabled) && Boolean(mixpanelToken);
    analyticsState.cardSampling = Number(analyticsCardSampling) || 0;
    analyticsState.debug = import.meta.dev || Boolean(analyticsDebug);

    if (!analyticsState.enabled) {
        return;
    }

    const auth = useAuthStore();
    const analytics = useAnalytics();
    const route = useRoute();

    // Synchronously, from window.location: the client router's first navigation
    // (and the auth middleware's /login redirect) runs after all plugins, so the
    // landing URL still has its UTMs here. Reading route.query later lost them.
    const attribution = captureAttribution();
    const entryPath = window.location.pathname;
    const profile = profilePropsOf(attribution);
    analyticsState.profileOnce = profile.once;
    analyticsState.profileLatest = profile.latest;

    // GA4 forwarder (acquisition only). The gtag.js tag is server-rendered in
    // <head> (nuxt.config), which defines the global `gtag`/`dataLayer`; mirror
    // the conversion events to it.
    analyticsState.gtag = (command: string, ...args: unknown[]) => {
        const w = window as unknown as { gtag?: (...a: unknown[]) => void };
        w.gtag?.(command, ...args);
    };

    // Track every SPA route change (no-op until the SDK has loaded below).
    useRouter().afterEach((to) => {
        analytics.trackPageview(to.path);
    });

    // Load the SDK and fire boot events AFTER hydration — never block the plugin
    // chain (an awaited dynamic import here delays mount and breaks the first
    // client-side navigation/redirect, leaving pages blank until a full reload).
    onNuxtReady(async () => {
        const locale = (nuxtApp.$i18n as { locale?: { value?: string } } | undefined)?.locale
            ?.value;

        await loadMixpanel(mixpanelToken, analyticsState.debug);

        const anonId = getAnonId();

        analyticsState.baseProps = {
            platform: 'web',
            // Tag every event so dev/local traffic can be excluded from reports
            // even if analytics is left on in development.
            // dev.mnemio.xyz is a production build too: tell it apart by host.
            environment: import.meta.dev
                ? 'development'
                : window.location.hostname.startsWith('dev.')
                  ? 'staging'
                  : 'production',
            app_locale: locale ?? 'en',
            // first_* / last_* acquisition (utm, ref, channel) on every event.
            ...superPropsOf(attribution),
        };
        analytics.registerSuper({
            ...analyticsState.baseProps,
            // Stable per-browser id (localStorage) on every event — keeps a visitor
            // tied to one identity across days, before and after they sign in.
            ...(anonId ? { anonymous_id: anonId } : {}),
            plan: auth.plan,
        });

        // Best practice: only identify a KNOWN user. Anonymous visitors keep
        // Mixpanel's auto $device_id (localStorage-persisted, stable across days);
        // our `anonymous_id` super-prop above is the controlled handle on each event.
        if (auth.isAuthenticated && auth.currentUser) {
            analytics.identify(auth.currentUser.id);
            analytics.setUserProps({ plan: auth.plan, app_locale: locale ?? 'en' });
        }

        analytics.track('app_opened', {
            is_authenticated: auth.isAuthenticated,
            entry_path: entryPath,
        });
        analytics.flushPending();

        // Initial pageview; subsequent navigations are handled by the router hook.
        analytics.trackPageview(route.path);
    });
});
