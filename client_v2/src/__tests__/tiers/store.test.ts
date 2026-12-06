import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    apiGetFilterTiers: vi.fn(),
    apiSetFilterTiers: vi.fn(() => Promise.resolve(undefined)),
    addSuccessToast: vi.fn(),
    addErrorToast: vi.fn(),
}));

vi.mock('panel/api/fork', () => ({
    apiClient: {
        getFilterTiers: mocks.apiGetFilterTiers,
        setFilterTiers: mocks.apiSetFilterTiers,
    },
}));

vi.mock('panel/stores/toasts', () => ({
    addSuccessToast: mocks.addSuccessToast,
    addErrorToast: mocks.addErrorToast,
}));

import { getTiers, saveTier, deleteTier, tiersState } from 'panel/stores/tiers';

describe('tiers store', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.apiGetFilterTiers.mockResolvedValue([]);
    });

    describe('getTiers', () => {
        it('populates state from the API response', async () => {
            mocks.apiGetFilterTiers.mockResolvedValue([{ name: 'family', filter_ids: [1, 2] }]);

            await getTiers();

            expect(tiersState.tiers).toEqual([{ name: 'family', filter_ids: [1, 2] }]);
        });
    });

    describe('saveTier', () => {
        it('appends a new tier without disturbing existing ones', async () => {
            mocks.apiGetFilterTiers.mockResolvedValue([{ name: 'family', filter_ids: [1] }]);
            await getTiers();

            const result = await saveTier({ name: 'strict', filter_ids: [1, 2] });

            expect(result).toBe(true);
            expect(mocks.apiSetFilterTiers).toHaveBeenCalledWith([
                { name: 'family', filter_ids: [1] },
                { name: 'strict', filter_ids: [1, 2] },
            ]);
            expect(tiersState.tiers).toEqual([
                { name: 'family', filter_ids: [1] },
                { name: 'strict', filter_ids: [1, 2] },
            ]);
        });

        it('replaces only the entry matching originalName in edit mode', async () => {
            mocks.apiGetFilterTiers.mockResolvedValue([
                { name: 'family', filter_ids: [1] },
                { name: 'strict', filter_ids: [1, 2] },
            ]);
            await getTiers();

            await saveTier({ name: 'family', filter_ids: [1, 3] }, 'family');

            expect(tiersState.tiers).toEqual([
                { name: 'family', filter_ids: [1, 3] },
                { name: 'strict', filter_ids: [1, 2] },
            ]);
        });

        it('returns false and does not mutate state on API failure', async () => {
            mocks.apiGetFilterTiers.mockResolvedValue([{ name: 'family', filter_ids: [1] }]);
            await getTiers();
            mocks.apiSetFilterTiers.mockRejectedValueOnce(new Error('boom'));

            const result = await saveTier({ name: 'strict', filter_ids: [1] });

            expect(result).toBe(false);
            expect(tiersState.tiers).toEqual([{ name: 'family', filter_ids: [1] }]);
            expect(mocks.addErrorToast).toHaveBeenCalled();
        });
    });

    describe('deleteTier', () => {
        it('removes only the named tier', async () => {
            mocks.apiGetFilterTiers.mockResolvedValue([
                { name: 'family', filter_ids: [1] },
                { name: 'strict', filter_ids: [1, 2] },
            ]);
            await getTiers();

            const result = await deleteTier('family');

            expect(result).toBe(true);
            expect(mocks.apiSetFilterTiers).toHaveBeenCalledWith([
                { name: 'strict', filter_ids: [1, 2] },
            ]);
            expect(tiersState.tiers).toEqual([{ name: 'strict', filter_ids: [1, 2] }]);
        });
    });
});
