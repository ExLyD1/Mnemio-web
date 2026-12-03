export type InAppBrowser = 'threads' | 'instagram' | 'facebook' | 'tiktok';

/**
 * Social apps' built-in browsers, where Google blocks sign-in (disallowed_useragent).
 * Threads' user agent says "Barcelona" (its internal name).
 */
export const detectInAppBrowser = (ua: string): InAppBrowser | null => {
    if (/Barcelona/i.test(ua)) {
        return 'threads';
    }
    if (/Instagram/i.test(ua)) {
        return 'instagram';
    }
    if (/FBAN|FBAV|FB_IAB/i.test(ua)) {
        return 'facebook';
    }
    if (/musical_ly|TikTok|BytedanceWebview/i.test(ua)) {
        return 'tiktok';
    }
    return null;
};

/** Android: an intent link that reopens the page in Chrome; null elsewhere. */
export const openInChromeUrl = (href: string, ua: string): string | null => {
    if (!/Android/i.test(ua)) {
        return null;
    }
    const url = new URL(href);
    return `intent://${url.host}${url.pathname}${url.search}#Intent;scheme=https;package=com.android.chrome;end`;
};
