import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@solidjs/testing-library';
import userEvent from '@testing-library/user-event';
import { closeModal } from 'panel/stores/modals';
import { copy, copyInDom } from 'panel/__tests__/helpers/copy';

const mockTiersState = {
    tiers: [] as Array<{ name: string; filter_ids: number[] }>,
    processingTiers: false,
    processingSaveTier: false,
    processingDeleteTier: false,
};

const mockFilteringState = {
    filters: [
        { id: 1, name: 'EasyList', url: 'u1', enabled: true, rulesCount: 1, lastUpdated: '' },
    ],
};

const mockDashboardState = {
    clients: [] as Array<{ name: string; filter_tier?: string }>,
};

const tiersMocks = vi.hoisted(() => ({
    getTiers: vi.fn(),
    saveTier: vi.fn(() => Promise.resolve(true)),
    deleteTier: vi.fn(() => Promise.resolve(true)),
}));

vi.mock('panel/stores/tiers', () => ({
    get tiersState() {
        return mockTiersState;
    },
    getTiers: tiersMocks.getTiers,
    saveTier: tiersMocks.saveTier,
    deleteTier: tiersMocks.deleteTier,
}));

vi.mock('panel/stores/filtering', () => ({
    get filteringState() {
        return mockFilteringState;
    },
    getFilteringStatus: vi.fn(),
}));

const dashboardMocks = vi.hoisted(() => ({
    getClients: vi.fn(),
}));

vi.mock('panel/stores/dashboard', () => ({
    get dashboardState() {
        return mockDashboardState;
    },
    getClients: dashboardMocks.getClients,
}));

import { Tiers } from 'panel/components/FilterLists/Tiers';

describe('Tiers page', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockTiersState.tiers = [];
        mockDashboardState.clients = [];
        closeModal();
    });

    it('renders the empty state with an add-tier call to action', () => {
        render(() => <Tiers />);
        expect(screen.getByText(/add your first one/i)).toBeInTheDocument();
    });

    it('renders a row per tier', () => {
        mockTiersState.tiers = [{ name: 'family', filter_ids: [1] }];
        render(() => <Tiers />);
        expect(screen.getByText('family')).toBeInTheDocument();
    });

    it('fetches clients on mount so the delete-confirmation count is accurate on a direct/reload visit', () => {
        render(() => <Tiers />);

        expect(dashboardMocks.getClients).toHaveBeenCalled();
    });

    it('opens the add-tier dialog from the Add tier button', async () => {
        render(() => <Tiers />);

        await userEvent.click(screen.getByRole('button', { name: copyInDom('add_tier') }));

        expect(document.querySelector('.dialog-title')?.textContent).toBe(copy('tier_add'));
    });

    it('opens the delete confirmation with the affected client count', async () => {
        mockTiersState.tiers = [{ name: 'family', filter_ids: [1] }];
        mockDashboardState.clients = [{ name: 'kid-tablet', filter_tier: 'family' }];
        render(() => <Tiers />);

        await userEvent.click(
            screen.getByRole('button', { name: copyInDom('delete_table_action') }),
        );

        expect(
            screen.getByText(/1 client\(s\) will fall back to global filtering/),
        ).toBeInTheDocument();
    });
});
