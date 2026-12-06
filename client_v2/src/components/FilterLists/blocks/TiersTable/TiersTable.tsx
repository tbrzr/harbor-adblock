import { createMemo } from 'solid-js';
import cn from 'clsx';

import type { Tier } from 'panel/stores/tiers';
import intl from 'panel/common/intl';
import { Table, type TableColumn } from 'panel/common/ui/Table';
import { Icon } from 'panel/common/ui/Icon';
import theme from 'panel/lib/theme';

type Props = {
    tiers: Tier[];
    processing: boolean;
    addTier: () => void;
    editTier: (tier: Tier) => void;
    deleteTier: (tier: Tier) => void;
};

export const TiersTable = (props: Props) => {
    const columns = createMemo<TableColumn<Tier>[]>(() => [
        {
            key: 'name',
            header: { text: intl.getMessage('name_label') },
            accessor: 'name',
            sortable: true,
            render: (value: string) => (
                <div class={theme.table.cell}>
                    <span class={theme.table.cellLabel}>{intl.getMessage('name_label')}</span>
                    <div class={theme.table.cellValueText}>
                        <span class={theme.common.textOverflow}>{value}</span>
                    </div>
                </div>
            ),
        },
        {
            key: 'filter_ids',
            header: { text: intl.getMessage('tier_lists_label') },
            accessor: (row: Tier) => row.filter_ids.length,
            sortable: true,
            render: (_value: number, row: Tier) => (
                <div class={theme.table.cell}>
                    <span class={theme.table.cellLabel}>
                        {intl.getMessage('tier_lists_label')}
                    </span>
                    <div class={theme.table.cellValueText}>
                        <span>
                            {intl.getMessage('tier_lists_count', {
                                count: String(row.filter_ids.length),
                            })}
                        </span>
                    </div>
                </div>
            ),
        },
        {
            key: 'actions',
            header: { text: '' },
            accessor: 'name',
            sortable: false,
            width: 80,
            render: (_value: string, row: Tier) => (
                <div class={theme.table.cell}>
                    <div class={theme.table.cellValue}>
                        <div class={theme.table.cellActions}>
                            <button
                                type="button"
                                onClick={() => props.editTier(row)}
                                disabled={props.processing}
                                class={theme.table.action}
                                title={intl.getMessage('edit_table_action')}
                                aria-label={intl.getMessage('edit_table_action')}
                                data-table-action
                            >
                                <Icon icon="edit" color="gray" />
                                <span class={theme.table.actionLabel}>
                                    {intl.getMessage('edit_table_action')}
                                </span>
                            </button>

                            <button
                                type="button"
                                onClick={() => props.deleteTier(row)}
                                disabled={props.processing}
                                class={cn(theme.table.action, theme.table.action_danger)}
                                title={intl.getMessage('delete_table_action')}
                                aria-label={intl.getMessage('delete_table_action')}
                                data-table-action
                            >
                                <Icon icon="delete" color="red" />
                                <span class={theme.table.actionLabel}>
                                    {intl.getMessage('delete_table_action')}
                                </span>
                            </button>
                        </div>
                    </div>
                </div>
            ),
        },
    ]);

    return (
        <Table<Tier>
            data={props.tiers}
            columns={columns()}
            emptyTable={
                <div class={theme.text.t3}>
                    {intl.getMessage('tiers_empty', {
                        button: (text: string) => (
                            <button
                                type="button"
                                class={theme.link.link}
                                onClick={() => props.addTier()}
                            >
                                {text}
                            </button>
                        ),
                    })}
                </div>
            }
        />
    );
};
