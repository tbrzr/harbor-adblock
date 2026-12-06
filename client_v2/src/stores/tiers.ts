import { createStore } from 'solid-js/store';
import { untrack } from 'solid-js';
import { apiClient } from 'panel/api/fork';
import intl from 'panel/common/intl';
import { addErrorToast, addSuccessToast } from './toasts';

export type Tier = {
    name: string;
    filter_ids: number[];
};

type TiersState = {
    tiers: Tier[];
    processingTiers: boolean;
    processingSaveTier: boolean;
    processingDeleteTier: boolean;
};

const initialState: TiersState = {
    tiers: [],
    processingTiers: false,
    processingSaveTier: false,
    processingDeleteTier: false,
};

const [state, setState] = createStore<TiersState>(initialState);

export const getTiers = async () => {
    setState('processingTiers', true);
    try {
        const data = await apiClient.getFilterTiers();
        setState({ tiers: data || [], processingTiers: false });
    } catch (error) {
        addErrorToast({ error });
        setState('processingTiers', false);
    }
};

export const saveTier = async (tier: Tier, originalName?: string): Promise<boolean> => {
    setState('processingSaveTier', true);
    try {
        const current = untrack(() => state.tiers);
        const next = originalName
            ? current.map((t) => (t.name === originalName ? tier : t))
            : [...current, tier];

        await apiClient.setFilterTiers(next);
        setState({ tiers: next, processingSaveTier: false });
        addSuccessToast(intl.getMessage('changes_saved_success'));
        return true;
    } catch (error) {
        addErrorToast({ error });
        setState('processingSaveTier', false);
        return false;
    }
};

export const deleteTier = async (name: string): Promise<boolean> => {
    setState('processingDeleteTier', true);
    try {
        const current = untrack(() => state.tiers);
        const next = current.filter((t) => t.name !== name);

        await apiClient.setFilterTiers(next);
        setState({ tiers: next, processingDeleteTier: false });
        return true;
    } catch (error) {
        addErrorToast({ error });
        setState('processingDeleteTier', false);
        return false;
    }
};

export const tiersState = untrack(() => state);
