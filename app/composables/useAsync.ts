import { ref, shallowRef } from 'vue';
import { tryUseNuxtApp } from '#app';
import { useAnalytics } from '@/composables/useAnalytics';

// A dead session ends in a redirect to /login, not a friction point.
const SILENT_CODES = new Set(['AUTH_INVALID_REFRESH']);

export interface ApiError {
    code: string;
    message: string;
    details?: Record<string, unknown>;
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
            if (!SILENT_CODES.has(error.value.code)) {
                useAnalytics().track('api_error', {
                    error_code: error.value.code,
                    screen: String(router?.currentRoute.value.name ?? 'unknown'),
                });
            }
            return null;
        } finally {
            loading.value = false;
        }
    };

    return { data, error, loading, execute };
};
