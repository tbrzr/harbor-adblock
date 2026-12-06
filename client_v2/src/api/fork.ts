import { customFetch } from './customFetch';

// Fork-only endpoints (filter tiers, password reset) that are not in upstream's
// OpenAPI spec, so orval does not generate them. Same customFetch mutator as
// generated.ts, so error format and 403 redirect behavior match.

const post = <T>(url: string, body?: unknown) =>
    customFetch<T>(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
    });

export const apiClient = {
    getFilterTiers: () => customFetch<any>('control/filtering/tiers', { method: 'GET' }),

    setFilterTiers: (tiers: any) => post<void>('control/filtering/set_tiers', tiers),

    changePassword: (data: { current_password: string; new_password: string }) =>
        post<{ recovery_code: string }>('control/change_password', data),

    generateRecoveryCode: () => post<{ recovery_code: string }>('control/recovery_code/generate'),

    resetPassword: (data: { name: string; recovery_code: string; new_password: string }) =>
        post<{ recovery_code: string }>('control/forgot_password/reset', data),
};
