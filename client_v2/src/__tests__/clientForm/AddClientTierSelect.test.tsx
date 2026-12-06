import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@solidjs/testing-library';
import userEvent from '@testing-library/user-event';
import { HashRouter, Route } from '@solidjs/router';

const mockDashboardState = {
    clients: [] as any[],
    supportedTags: [] as string[],
};

const mockTiersState = {
    tiers: [{ name: 'family', filter_ids: [1] }],
    processingTiers: false,
    processingSaveTier: false,
    processingDeleteTier: false,
};

vi.mock('panel/stores/dashboard', () => ({
    get dashboardState() {
        return mockDashboardState;
    },
    getClients: vi.fn(),
}));

vi.mock('panel/stores/tiers', () => ({
    get tiersState() {
        return mockTiersState;
    },
    getTiers: vi.fn(),
}));

import { AddClient } from 'panel/components/Clients/AddClient/AddClient';
import { clearClientForm, updateClientFormField, clientFormState } from 'panel/stores/clientForm';
import { copyInDom } from 'panel/__tests__/helpers/copy';

const renderAddClient = () =>
    render(() => (
        <HashRouter>
            <Route path="/" component={AddClient} />
        </HashRouter>
    ));

const getTrigger = () =>
    document.getElementById('filter-tier-select')?.querySelector('button') as HTMLButtonElement;

describe('AddClient blocklist tier field', () => {
    beforeEach(() => {
        clearClientForm();
    });

    it('shows the global default option plus every configured tier', async () => {
        renderAddClient();
        await userEvent.click(getTrigger());

        expect(screen.getByTestId('filter-tier-option-')).toHaveTextContent(
            copyInDom('clients_filter_tier_global_option'),
        );
        expect(screen.getByTestId('filter-tier-option-family')).toHaveTextContent('family');
    });

    it('reflects an already-selected tier from clientFormState', () => {
        updateClientFormField({ field: 'filter_tier', value: 'family' });
        renderAddClient();

        expect(getTrigger()).toHaveTextContent('family');
    });

    it('shows an orphaned/stale tier name honestly instead of silently falling back to Global default', async () => {
        updateClientFormField({ field: 'filter_tier', value: 'deleted-tier' });
        renderAddClient();

        expect(getTrigger()).toHaveTextContent('deleted-tier');
        expect(getTrigger()).not.toHaveTextContent(copyInDom('clients_filter_tier_global_option'));

        await userEvent.click(getTrigger());
        expect(screen.getByTestId('filter-tier-option-deleted-tier')).toHaveTextContent(
            'deleted-tier',
        );
    });

    it('is disabled while use_global_settings is on', () => {
        updateClientFormField({ field: 'use_global_settings', value: true });
        renderAddClient();

        expect(getTrigger()).toBeDisabled();
    });

    it('updates clientFormState.filter_tier when a tier is chosen', async () => {
        renderAddClient();
        await userEvent.click(getTrigger());
        await userEvent.click(screen.getByTestId('filter-tier-option-family'));

        expect(clientFormState.filter_tier).toBe('family');
    });
});
