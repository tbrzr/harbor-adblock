import { createSignal, createEffect, createMemo, For, untrack } from 'solid-js';
import cn from 'clsx';

import intl from 'panel/common/intl';
import { Dialog } from 'panel/common/ui/Dialog/Dialog';
import { MODAL_TYPE } from 'panel/helpers/constants';
import { ModalWrapper } from 'panel/common/ui/ModalWrapper';
import { closeModal, modalsState } from 'panel/stores/modals';
import theme from 'panel/lib/theme';
import { Button } from 'panel/common/ui/Button';
import { Input } from 'panel/common/controls/Input';
import { Checkbox } from 'panel/common/controls/Checkbox';
import { validateRequiredValue } from 'panel/helpers/validators';
import { saveTier, tiersState, type Tier } from 'panel/stores/tiers';
import { filteringState } from 'panel/stores/filtering';

type ConfigureTierModalIdType = 'ADD_TIER' | 'EDIT_TIER';

type Props = {
    modalId: ConfigureTierModalIdType;
    tierToEdit?: Tier;
};

const getTitle = (modalId: ConfigureTierModalIdType) => {
    if (modalId === MODAL_TYPE.EDIT_TIER) {
        return intl.getMessage('tier_edit');
    }

    return intl.getMessage('tier_add');
};

export const ConfigureTierModal = (props: Props) => {
    const [name, setName] = createSignal(untrack(() => props.tierToEdit?.name) ?? '');
    const [selectedIds, setSelectedIds] = createSignal<number[]>(
        untrack(() => props.tierToEdit?.filter_ids) ?? [],
    );
    const [nameError, setNameError] = createSignal<string | undefined>();
    const [listsError, setListsError] = createSignal<string | undefined>();

    createEffect(() => {
        if (modalsState.modalId !== props.modalId) return;
        setName(untrack(() => props.tierToEdit?.name) ?? '');
        setSelectedIds(untrack(() => props.tierToEdit?.filter_ids) ?? []);
        setNameError(undefined);
        setListsError(undefined);
    });

    const enabledFilters = createMemo(() => filteringState.filters.filter((f) => f.enabled));

    const toggleId = (id: number) => {
        setSelectedIds((prev) =>
            prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id],
        );
    };

    const validate = () => {
        let nameErr: string | undefined;
        if (props.modalId === MODAL_TYPE.ADD_TIER) {
            nameErr = validateRequiredValue(name());
            if (!nameErr && tiersState.tiers.some((t) => t.name === name())) {
                nameErr = intl.getMessage('tier_name_exists');
            }
        }

        const listsErr =
            selectedIds().length === 0 ? intl.getMessage('tier_lists_required') : undefined;

        setNameError(nameErr);
        setListsError(listsErr);

        return !nameErr && !listsErr;
    };

    const handleFormSubmit = async (e: Event) => {
        e.preventDefault();

        if (!validate()) {
            return;
        }

        const originalName =
            props.modalId === MODAL_TYPE.EDIT_TIER ? props.tierToEdit?.name : undefined;
        const didSave = await saveTier({ name: name(), filter_ids: selectedIds() }, originalName);

        if (didSave) {
            closeModal();
        }
    };

    const handleCancel = () => {
        setNameError(undefined);
        setListsError(undefined);
        closeModal();
    };

    return (
        <ModalWrapper id={props.modalId}>
            <Dialog visible onClose={handleCancel} title={getTitle(props.modalId)}>
                <form onSubmit={handleFormSubmit}>
                    <div class={theme.form.group}>
                        <div class={theme.form.input}>
                            <Input
                                type="text"
                                id="tier_name"
                                label={intl.getMessage('name_label')}
                                value={name()}
                                disabled={props.modalId === MODAL_TYPE.EDIT_TIER}
                                onChange={(e) => setName((e.target as HTMLInputElement).value)}
                                errorMessage={nameError()}
                            />
                        </div>
                    </div>

                    <div class={theme.form.group}>
                        <div class={cn(theme.text.t2, theme.text.semibold)}>
                            {intl.getMessage('tier_lists_label')}
                        </div>

                        <For each={enabledFilters()}>
                            {(filter) => (
                                <Checkbox
                                    id={`tier_filter_${filter.id}`}
                                    checked={selectedIds().includes(filter.id)}
                                    onChange={() => toggleId(filter.id)}
                                >
                                    {filter.name}
                                </Checkbox>
                            )}
                        </For>

                        {listsError() && <div class={theme.form.error}>{listsError()}</div>}
                    </div>

                    <div class={theme.dialog.footer}>
                        <Button
                            type="submit"
                            id="tier_save"
                            variant="primary"
                            size="small"
                            disabled={tiersState.processingSaveTier}
                            class={theme.dialog.button}
                        >
                            {intl.getMessage('save')}
                        </Button>

                        <Button
                            type="button"
                            id="tier_cancel"
                            variant="secondary"
                            size="small"
                            onClick={handleCancel}
                            class={theme.dialog.button}
                        >
                            {intl.getMessage('cancel')}
                        </Button>
                    </div>
                </form>
            </Dialog>
        </ModalWrapper>
    );
};
