import { createSignal, createMemo, createEffect, Show, onMount } from 'solid-js';
import cn from 'clsx';

import intl from 'panel/common/intl';
import { MODAL_TYPE } from 'panel/helpers/constants';
import theme from 'panel/lib/theme';
import { getFilteringStatus } from 'panel/stores/filtering';
import { getTiers, tiersState, type Tier } from 'panel/stores/tiers';
import { getClients } from 'panel/stores/dashboard';
import { openModal } from 'panel/stores/modals';
import { PageLoader } from 'panel/common/ui/Loader';
import { PlusButton } from 'panel/common/ui/PlusButton';
import { ConfigureTierModal } from 'panel/components/FilterLists/blocks/ConfigureTierModal';
import { DeleteTierModal } from 'panel/components/FilterLists/blocks/DeleteTierModal';
import { TiersTable } from 'panel/components/FilterLists/blocks/TiersTable';

import s from './FilterLists.module.pcss';

export const Tiers = () => {
    const [currentTier, setCurrentTier] = createSignal<Tier | undefined>();
    const [isInitialLoad, setIsInitialLoad] = createSignal(true);

    onMount(() => {
        getFilteringStatus();
        getTiers();
        getClients();
    });

    createEffect(() => {
        if (!tiersState.processingTiers && isInitialLoad()) {
            setIsInitialLoad(false);
        }
    });

    const isDataReady = createMemo(() => tiersState.processingTiers && isInitialLoad());

    const openAddTierModal = () => {
        setCurrentTier(undefined);
        openModal(MODAL_TYPE.ADD_TIER);
    };

    const openEditTierModal = (tier: Tier) => {
        setCurrentTier(tier);
        openModal(MODAL_TYPE.EDIT_TIER);
    };

    const openDeleteTierModal = (tier: Tier) => {
        setCurrentTier(tier);
        openModal(MODAL_TYPE.DELETE_TIER);
    };

    return (
        <div class={theme.layout.container}>
            <div class={theme.layout.containerIn}>
                <Show
                    when={isDataReady()}
                    fallback={
                        <>
                            <div class={s.header}>
                                <h1
                                    class={cn(
                                        theme.layout.title,
                                        theme.title.h4,
                                        theme.title.h3_tablet,
                                    )}
                                >
                                    {intl.getMessage('tiers_title')}
                                </h1>
                            </div>

                            <div class={s.desc}>{intl.getMessage('tiers_desc')}</div>

                            <div class={cn(s.group, s.buttonGroup)}>
                                <PlusButton onClick={openAddTierModal}>
                                    {intl.getMessage('add_tier')}
                                </PlusButton>
                            </div>

                            <div class={cn(s.group, s.tableGroup)}>
                                <TiersTable
                                    tiers={tiersState.tiers}
                                    processing={
                                        tiersState.processingSaveTier ||
                                        tiersState.processingDeleteTier
                                    }
                                    addTier={openAddTierModal}
                                    editTier={openEditTierModal}
                                    deleteTier={openDeleteTierModal}
                                />
                            </div>

                            <ConfigureTierModal modalId={MODAL_TYPE.ADD_TIER} />

                            <ConfigureTierModal
                                modalId={MODAL_TYPE.EDIT_TIER}
                                tierToEdit={currentTier()}
                            />

                            <DeleteTierModal
                                tierToDelete={currentTier()}
                                setTierToDelete={setCurrentTier}
                            />
                        </>
                    }
                >
                    <PageLoader />
                </Show>
            </div>
        </div>
    );
};
