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

/**
 * A link that reopens this page in the phone's real browser:
 * Android → Chrome via an intent; iOS → Safari via x-safari-https (works in
 * some in-app browsers, not all, so keep a "copy link" fallback next to it).
 */
export const openInBrowserUrl = (href: string, ua: string): string | null => {
    const url = new URL(href);
    if (/Android/i.test(ua)) {
        return `intent://${url.host}${url.pathname}${url.search}#Intent;scheme=https;package=com.android.chrome;end`;
    }
    if (/iPhone|iPad|iPod/i.test(ua)) {
        return `x-safari-${url.href}`;
    }
    return null;
};
