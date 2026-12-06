import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@solidjs/testing-library';
import userEvent from '@testing-library/user-event';

const mockTiersState = {
    tiers: [] as Array<{ name: string; filter_ids: number[] }>,
    processingSaveTier: false,
};

const mockFilteringState = {
    filters: [
        { id: 1, name: 'EasyList', url: 'u1', enabled: true, rulesCount: 1, lastUpdated: '' },
        { id: 2, name: 'Adult content', url: 'u2', enabled: true, rulesCount: 1, lastUpdated: '' },
        { id: 3, name: 'Disabled list', url: 'u3', enabled: false, rulesCount: 1, lastUpdated: '' },
    ],
};

const tiersMocks = vi.hoisted(() => ({
    saveTier: vi.fn(() => Promise.resolve(true)),
}));

vi.mock('panel/stores/tiers', () => ({
    get tiersState() {
        return mockTiersState;
    },
    saveTier: tiersMocks.saveTier,
}));

vi.mock('panel/stores/filtering', () => ({
    get filteringState() {
        return mockFilteringState;
    },
}));

import { openModal, closeModal } from 'panel/stores/modals';
import { MODAL_TYPE } from 'panel/helpers/constants';
import { ConfigureTierModal } from 'panel/components/FilterLists/blocks/ConfigureTierModal';
import { copy, copyInDom } from 'panel/__tests__/helpers/copy';

describe('ConfigureTierModal', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockTiersState.tiers = [];
        closeModal();
    });

    it('only lists currently enabled blocklists as checkboxes', () => {
        openModal(MODAL_TYPE.ADD_TIER);
        render(() => <ConfigureTierModal modalId={MODAL_TYPE.ADD_TIER} />);

        expect(screen.getByText('EasyList')).toBeInTheDocument();
        expect(screen.getByText('Adult content')).toBeInTheDocument();
        expect(screen.queryByText('Disabled list')).not.toBeInTheDocument();
    });

    it('blocks save with no name and no lists checked, then saves once both are provided', async () => {
        openModal(MODAL_TYPE.ADD_TIER);
        render(() => <ConfigureTierModal modalId={MODAL_TYPE.ADD_TIER} />);

        await userEvent.click(screen.getByText(copyInDom('save')));
        expect(tiersMocks.saveTier).not.toHaveBeenCalled();
        expect(screen.getByText(copy('tier_lists_required'))).toBeInTheDocument();

        await userEvent.type(screen.getByLabelText(copyInDom('name_label')), 'family');
        await userEvent.click(screen.getByText('EasyList'));
        await userEvent.click(screen.getByText(copyInDom('save')));

        expect(tiersMocks.saveTier).toHaveBeenCalledWith(
            { name: 'family', filter_ids: [1] },
            undefined,
        );
    });

    it('blocks save when the name collides with an existing tier', async () => {
        mockTiersState.tiers = [{ name: 'family', filter_ids: [1] }];
        openModal(MODAL_TYPE.ADD_TIER);
        render(() => <ConfigureTierModal modalId={MODAL_TYPE.ADD_TIER} />);

        await userEvent.type(screen.getByLabelText(copyInDom('name_label')), 'family');
        await userEvent.click(screen.getByText('EasyList'));
        await userEvent.click(screen.getByText(copyInDom('save')));

        expect(tiersMocks.saveTier).not.toHaveBeenCalled();
        expect(screen.getByText(copy('tier_name_exists'))).toBeInTheDocument();
    });

    it('renders the name input disabled in edit mode and saves with originalName', async () => {
        openModal(MODAL_TYPE.EDIT_TIER);
        render(() => (
            <ConfigureTierModal
                modalId={MODAL_TYPE.EDIT_TIER}
                tierToEdit={{ name: 'family', filter_ids: [1] }}
            />
        ));

        expect(screen.getByLabelText(copyInDom('name_label'))).toBeDisabled();

        await userEvent.click(screen.getByText('Adult content'));
        await userEvent.click(screen.getByText(copyInDom('save')));

        expect(tiersMocks.saveTier).toHaveBeenCalledWith(
            { name: 'family', filter_ids: [1, 2] },
            'family',
        );
    });

    it('discards an abandoned edit and re-seeds from the tier when the same tier is reopened after Cancel', async () => {
        const tier = { name: 'family', filter_ids: [1] };
        openModal(MODAL_TYPE.EDIT_TIER);
        render(() => <ConfigureTierModal modalId={MODAL_TYPE.EDIT_TIER} tierToEdit={tier} />);

        expect(screen.getByLabelText('EasyList')).toBeChecked();
        expect(screen.getByLabelText('Adult content')).not.toBeChecked();

        // Toggle an edit that will NOT be saved.
        await userEvent.click(screen.getByText('Adult content'));
        expect(screen.getByLabelText('Adult content')).toBeChecked();

        // Cancel without saving.
        await userEvent.click(screen.getByText(copyInDom('cancel')));

        // Reopen the SAME tier (same object reference) via Edit again.
        openModal(MODAL_TYPE.EDIT_TIER);

        // Must reflect the tier's actual persisted filter_ids, not the abandoned edit.
        expect(screen.getByLabelText('EasyList')).toBeChecked();
        expect(screen.getByLabelText('Adult content')).not.toBeChecked();
    });

    it('discards an abandoned add-tier draft when the add modal is reopened after Cancel', async () => {
        openModal(MODAL_TYPE.ADD_TIER);
        render(() => <ConfigureTierModal modalId={MODAL_TYPE.ADD_TIER} />);

        await userEvent.type(screen.getByLabelText(copyInDom('name_label')), 'family');
        await userEvent.click(screen.getByText('EasyList'));
        expect(screen.getByLabelText(copyInDom('name_label'))).toHaveValue('family');

        // Cancel without saving.
        await userEvent.click(screen.getByText(copyInDom('cancel')));

        // Reopen Add tier again.
        openModal(MODAL_TYPE.ADD_TIER);

        expect(screen.getByLabelText(copyInDom('name_label'))).toHaveValue('');
        expect(screen.getByLabelText('EasyList')).not.toBeChecked();
    });
});
