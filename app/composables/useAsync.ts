import { ref, shallowRef } from 'vue';
import { tryUseNuxtApp } from '#app';
import { useAnalytics } from '@/composables/useAnalytics';

// A dead session ends in a redirect to /login, not a friction point.
const SILENT_CODES = new Set(['AUTH_INVALID_REFRESH']);
// Normal-use outcomes (typo, taken email, plan limit): still tracked, but flagged so the
// failure chart can filter them out with `expected != true`.
const EXPECTED_CODES = new Set([
    'AUTH_INVALID_CREDENTIALS',
    'EMAIL_NOT_VERIFIED',
    'AUTH_EMAIL_TAKEN',
    'AUTH_USERNAME_TAKEN',
    'AUTH_INVALID_CODE',
    'AUTH_OTP_COOLDOWN',
    'AUTH_OTP_EXHAUSTED',
    'PREMIUM_REQUIRED',
    'IMPORT_APKG_INVALID',
    'IMPORT_APKG_EMPTY',
    'IMPORT_APKG_UNSUPPORTED',
    'IMPORT_APKG_TOO_LARGE',
]);
// Only these messages are safe to send: fixed backend validation text or our own JS error.
// Others can echo user input (NETWORK_ERROR's message holds the full request URL).
const MESSAGE_CODES = new Set(['VALIDATION_ERROR', 'UNKNOWN']);

export interface ApiError {
    code: string;
    message: string;
    details?: Record<string, unknown>;
    /** HTTP status from `http()`; 0 = no response. */
    status?: number;
    /** `http()` request label, e.g. "PATCH /decks/:id". */
    endpoint?: string;
}

export const useAsync = <TArgs extends unknown[], TData>(
    fn: (...args: TArgs) => Promise<TData>,
) => {
    const data = shallowRef<TData | null>(null);
    const error = ref<ApiError | null>(null);
    const loading = ref(false);
    // Captured at creation (inside setup); execute() may run after an await.
    const router = tryUseNuxtApp()?.$router;

    const execute = async (...args: TArgs): Promise<TData | null> => {
        loading.value = true;
        error.value = null;
        try {
            const result = await fn(...args);
            data.value = result;
            return result;
        } catch (e) {
            error.value =
                e && typeof e === 'object' && 'code' in e && 'message' in e
                    ? (e as ApiError)
                    : {
                          code: 'UNKNOWN',
                          message: e instanceof Error ? e.message : 'Unknown error',
                      };
            const err = error.value;
            if (!SILENT_CODES.has(err.code)) {
                useAnalytics().track('api_error', {
                    error_code: err.code,
                    screen: String(router?.currentRoute.value.name ?? 'unknown'),
                    expected: EXPECTED_CODES.has(err.code),
                    ...(err.status !== undefined ? { status: err.status } : {}),
                    ...(err.endpoint ? { endpoint: err.endpoint } : {}),
                    ...(MESSAGE_CODES.has(err.code) ? { message: err.message.slice(0, 120) } : {}),
                });
            }
            return null;
        } finally {
            loading.value = false;
        }
    };

    return { data, error, loading, execute };
};
