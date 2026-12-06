import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@solidjs/testing-library';
import userEvent from '@testing-library/user-event';

const mockTiersState = { processingDeleteTier: false };
const mockDashboardState = { clients: [] as Array<{ name: string; filter_tier?: string }> };

const tiersMocks = vi.hoisted(() => ({
    deleteTier: vi.fn(() => Promise.resolve(true)),
}));

vi.mock('panel/stores/tiers', () => ({
    get tiersState() {
        return mockTiersState;
    },
    deleteTier: tiersMocks.deleteTier,
}));

vi.mock('panel/stores/dashboard', () => ({
    get dashboardState() {
        return mockDashboardState;
    },
}));

import { openModal } from 'panel/stores/modals';
import { MODAL_TYPE } from 'panel/helpers/constants';
import { DeleteTierModal } from 'panel/components/FilterLists/blocks/DeleteTierModal';
import { copyInDom } from 'panel/__tests__/helpers/copy';

describe('DeleteTierModal', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockDashboardState.clients = [];
    });

    it('shows how many clients are on the tier being deleted', () => {
        mockDashboardState.clients = [
            { name: 'kid-tablet', filter_tier: 'family' },
            { name: 'kid-laptop', filter_tier: 'family' },
            { name: 'router', filter_tier: '' },
        ];
        openModal(MODAL_TYPE.DELETE_TIER);
        render(() => (
            <DeleteTierModal
                tierToDelete={{ name: 'family', filter_ids: [1] }}
                setTierToDelete={() => {}}
            />
        ));

        expect(
            screen.getByText(/2 client\(s\) will fall back to global filtering/),
        ).toBeInTheDocument();
    });

    it('calls deleteTier with the tier name on confirm', async () => {
        openModal(MODAL_TYPE.DELETE_TIER);
        render(() => (
            <DeleteTierModal
                tierToDelete={{ name: 'family', filter_ids: [1] }}
                setTierToDelete={() => {}}
            />
        ));

        await userEvent.click(screen.getByText(copyInDom('remove')));

        expect(tiersMocks.deleteTier).toHaveBeenCalledWith('family');
    });
});
