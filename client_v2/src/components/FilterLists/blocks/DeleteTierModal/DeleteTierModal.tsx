import { Show } from 'solid-js';

import intl from 'panel/common/intl';
import { ConfirmDialog } from 'panel/common/ui/ConfirmDialog';
import { MODAL_TYPE } from 'panel/helpers/constants';
import { ModalWrapper } from 'panel/common/ui/ModalWrapper';
import { closeModal } from 'panel/stores/modals';
import { deleteTier, tiersState, type Tier } from 'panel/stores/tiers';
import { dashboardState } from 'panel/stores/dashboard';
import type { Client } from 'panel/initialState';

type Props = {
    tierToDelete?: Tier;
    setTierToDelete: (value: Tier | undefined) => void;
};

export const DeleteTierModal = (props: Props) => {
    const affectedClientCount = () =>
        (dashboardState.clients || []).filter(
            (c: Client) => c.filter_tier === props.tierToDelete?.name,
        ).length;

    const handleDeleteClose = () => {
        props.setTierToDelete(undefined);
        closeModal();
    };

    const handleDeleteConfirm = async () => {
        if (props.tierToDelete) {
            await deleteTier(props.tierToDelete.name);
        }
        handleDeleteClose();
    };

    return (
        <Show when={props.tierToDelete}>
            <ModalWrapper id={MODAL_TYPE.DELETE_TIER}>
                <ConfirmDialog
                    onClose={handleDeleteClose}
                    onConfirm={handleDeleteConfirm}
                    submitDisabled={tiersState.processingDeleteTier}
                    buttonText={intl.getMessage('remove')}
                    cancelText={intl.getMessage('cancel')}
                    title={intl.getMessage('tier_delete')}
                    text={intl.getMessage('tier_delete_desc', {
                        value: props.tierToDelete?.name || '',
                        count: String(affectedClientCount()),
                    })}
                    buttonVariant="danger"
                />
            </ModalWrapper>
        </Show>
    );
};
