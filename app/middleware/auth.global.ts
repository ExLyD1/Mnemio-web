import { useAuthStore } from '@/stores/auth';
import { sanitizeNext } from '@/utils/returnTo';
import { AUTH_HINT_COOKIE, readAccessToken } from '@/utils/authToken';

// Routes that require a logged-in user. Everything NOT matched here is public and
// open to anyone (landing, blog, discover, about, pricing, legal, OAuth + billing
// callbacks) — so crawlers and logged-out visitors can read all content.
const APP_PREFIXES = [
    '/dashboard',
    '/decks',
    '/study',
    '/review',
    '/statistics',
    '/profile',
    '/onboarding',
    '/ai',
    '/settings',
    '/checkout',
];

const requiresAuth = (path: string): boolean =>
    APP_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`));

// Logged-in users skip the two entry pages.
const entryRedirect = (path: string, next: unknown): string | null => {
    if (path === '/login') {
        return sanitizeNext(next) || '/dashboard';
    }
    return path === '/' ? '/dashboard' : null;
};

export default defineNuxtRouteMiddleware((to) => {
    // Server: only the "probably logged in" hint cookie is visible here. With it,
    // redirect before the landing/login page is ever rendered (crawlers have none).
    if (import.meta.server) {
        const target = useCookie(AUTH_HINT_COOKIE).value
            ? entryRedirect(to.path, to.query.next)
            : null;
        return target ? navigateTo(target, { redirectCode: 302 }) : undefined;
    }

    const auth = useAuthStore();

    // The landing page is SSR'd (for crawlers/logged-out visitors) and the auth
    // store's real hydration is an async apiMe() call — so on first client load,
    // isAuthenticated is still false for a brief moment even for a returning,
    // logged-in user, and this middleware would otherwise let the SSR'd landing
    // page flash on screen before hydrate() resolves and something re-routes them.
    // The access token in storage is a synchronous, no-network signal that's good
    // enough to redirect immediately; hydrate() still runs and is the source of
    // truth for actually loading the user and clearing an invalid session.
    const likelyAuthed = auth.isAuthenticated || !!readAccessToken();

    if (likelyAuthed) {
        // Convenience redirects for the two app-entry routes only. Content pages
        // (blog, discover, about, pricing, …) stay open — we just don't link to
        // them from the authed UI.
        const target = entryRedirect(to.path, to.query.next);
        if (!target) {
            return;
        }
        // Redirecting while the server's landing HTML is still hydrating gives the
        // app layout the landing layout's DOM. Go after hydration instead.
        if (useNuxtApp().isHydrating) {
            onNuxtReady(() => navigateTo(target, { replace: true }));
            return;
        }
        return navigateTo(target);
    }

    // Logged out: the app requires sign-in; all public content is open. Remember
    // where they were headed so we can return them there after login.
    if (requiresAuth(to.path)) {
        return navigateTo(`/login?next=${encodeURIComponent(to.fullPath)}`);
    }
});
