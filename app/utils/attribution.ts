/**
 * Acquisition attribution (first + last touch), kept in one localStorage key and
 * sent to Mixpanel only (super-props + profile). Pure helpers + one client-only
 * capture() the analytics plugin calls synchronously at boot — before the auth
 * middleware can redirect a logged-out visitor and drop the UTMs from the URL.
 *
 * - first: the first *meaningful* touch (UTM or external referrer). A "direct"
 *   first is upgraded once by a later meaningful touch.
 * - last: the latest meaningful touch. Never overwritten by an empty visit.
 */

export const UTM_KEYS = [
    'utm_source',
    'utm_medium',
    'utm_campaign',
    'utm_content',
    'utm_term',
] as const;
const PARAM_KEYS = [...UTM_KEYS, 'ref'] as const;
type ParamKey = (typeof PARAM_KEYS)[number];

export type Channel =
    'outreach' | 'social' | 'paid' | 'campaign' | 'organic_search' | 'referral' | 'direct';

export type Touch = Partial<Record<ParamKey, string>> & {
    channel: Channel;
    landing_path: string;
    referring_domain?: string;
    at: string;
};

export interface AttributionState {
    first: Touch;
    last: Touch;
}

const STORAGE_KEY = 'mnemio:attribution';
const MAX_LEN = 100;

const OUTREACH = new Set(['dm', 'outreach', 'message', 'messenger', 'email', 'cold']);
const SOCIAL = new Set(['social', 'post', 'story', 'bio', 'reel', 'comment', 'profile']);
const PAID = new Set(['cpc', 'ppc', 'paid', 'ads', 'paid_social']);
const SEARCH = /(^|\.)(google|bing|duckduckgo|yandex|yahoo|ecosia|baidu)\.[a-z.]+$/;
const SOCIAL_SITES =
    /(^|\.)(instagram\.com|facebook\.com|threads\.net|threads\.com|t\.co|x\.com|twitter\.com|t\.me|telegram\.org|tiktok\.com|linkedin\.com|youtube\.com|reddit\.com)$/;
// Hops inside our own flows (Google sign-in, Paddle checkout) are not acquisition.
const IGNORED_REFERRERS = /(^|\.)(accounts\.google\.com|paddle\.com|paddle\.net)$/;
// Pages we come back to from OAuth / billing — never a new touch.
const RETURN_PATHS = /^\/(auth|billing|checkout)(\/|$)/;

/** "a.b.mnemio.xyz" → "mnemio.xyz" (good enough for our own hosts). */
const baseDomain = (host: string) => host.split('.').slice(-2).join('.');

export const channelOf = (t: Omit<Touch, 'channel' | 'at'>): Channel => {
    const medium = t.utm_medium;
    if (medium && OUTREACH.has(medium)) {
        return 'outreach';
    }
    if (medium && SOCIAL.has(medium)) {
        return 'social';
    }
    if (medium && PAID.has(medium)) {
        return 'paid';
    }
    if (t.utm_source || t.utm_campaign || t.ref) {
        return 'campaign';
    }
    const domain = t.referring_domain;
    if (!domain) {
        return 'direct';
    }
    if (SEARCH.test(domain)) {
        return 'organic_search';
    }
    if (SOCIAL_SITES.test(domain)) {
        return 'social';
    }
    return 'referral';
};

/** Read one touch from a URL + document.referrer. */
export const readTouch = (url: URL, referrer: string, now = new Date()): Touch => {
    const touch: Omit<Touch, 'channel' | 'at'> = { landing_path: url.pathname };
    for (const key of PARAM_KEYS) {
        const value = url.searchParams.get(key)?.trim();
        if (value) {
            // Lowercase so "Telegram" and "telegram" are one source in reports.
            touch[key] = value.toLowerCase().slice(0, MAX_LEN);
        }
    }
    if (referrer) {
        try {
            const host = new URL(referrer).hostname.replace(/^www\./, '');
            if (baseDomain(host) !== baseDomain(url.hostname) && !IGNORED_REFERRERS.test(host)) {
                touch.referring_domain = host;
            }
        } catch {
            /* malformed referrer: ignore */
        }
    }
    return { ...touch, channel: channelOf(touch), at: now.toISOString() };
};

const meaningful = (t: Touch) => t.channel !== 'direct';

/** Combine what we stored with this visit's touch. Same object back if nothing changed. */
export const mergeTouch = (stored: AttributionState | null, touch: Touch): AttributionState => {
    if (!stored) {
        return { first: touch, last: touch };
    }
    if (!meaningful(touch)) {
        return stored;
    }
    return {
        first: meaningful(stored.first) ? stored.first : touch,
        last: touch,
    };
};

/** Parse the stored value, migrating the old flat first-touch record. */
export const parseStored = (raw: string | null): AttributionState | null => {
    if (!raw) {
        return null;
    }
    try {
        const v = JSON.parse(raw) as Record<string, unknown>;
        if (v.first && v.last) {
            return v as unknown as AttributionState;
        }
        // Legacy shape: { landing_path, captured_at, referrer?, utm_* }.
        const legacy: Omit<Touch, 'channel' | 'at'> = {
            landing_path: typeof v.landing_path === 'string' ? v.landing_path : '/',
        };
        for (const key of PARAM_KEYS) {
            if (typeof v[key] === 'string' && v[key]) {
                legacy[key] = String(v[key]).toLowerCase();
            }
        }
        if (typeof v.referrer === 'string') {
            try {
                legacy.referring_domain = new URL(v.referrer).hostname.replace(/^www\./, '');
            } catch {
                /* ignore */
            }
        }
        const touch: Touch = {
            ...legacy,
            channel: channelOf(legacy),
            at: typeof v.captured_at === 'string' ? v.captured_at : new Date().toISOString(),
        };
        return { first: touch, last: touch };
    } catch {
        return null;
    }
};

const prefixed = (prefix: 'first' | 'last', t: Touch): Record<string, string> => {
    const out: Record<string, string> = { [`${prefix}_channel`]: t.channel };
    for (const key of PARAM_KEYS) {
        const value = t[key];
        if (value) {
            out[`${prefix}_${key}`] = value;
        }
    }
    if (t.referring_domain) {
        out[`${prefix}_referring_domain`] = t.referring_domain;
    }
    if (prefix === 'first') {
        out.first_landing_path = t.landing_path;
    }
    return out;
};

/** Super-props for every event; first_* never collide with Mixpanel's own utm_*. */
export const superPropsOf = (s: AttributionState) => ({
    ...prefixed('first', s.first),
    ...prefixed('last', s.last),
});

/** Profile props: first_* via set_once (never overwritten), last_* via set. */
export const profilePropsOf = (s: AttributionState) => ({
    once: prefixed('first', s.first),
    latest: prefixed('last', s.last),
});

/**
 * Client-only. Read this visit's touch from the real landing URL, merge it with
 * what's stored, persist only when it changed. Returns the current state.
 */
export const captureAttribution = (): AttributionState => {
    let stored: AttributionState | null = null;
    try {
        stored = parseStored(localStorage.getItem(STORAGE_KEY));
    } catch {
        /* storage blocked */
    }
    const url = new URL(window.location.href);
    if (RETURN_PATHS.test(url.pathname) && stored) {
        return stored;
    }
    const next = mergeTouch(stored, readTouch(url, document.referrer));
    if (next !== stored) {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {
            /* storage blocked: attribution lives for this page load only */
        }
    }
    return next;
};
