import { useMemo, type ReactNode } from 'react';
import { useTranslation } from '@duncit/app-settings';
import type { WhatsappBotProvider } from '@duncit/gql-types';
import { DuncitTable, clientTableFetch, type DuncitColumn, type Translate } from '@duncit/table';
import { ActionsMenu, type ActionsMenuItem } from '@duncit/ui';
import type { NumberRow } from '../queries';
import { numberColumns, numberRowId, searchOfNumber } from './numberColumns';

interface Props {
  provider: WhatsappBotProvider;
  rows: readonly NumberRow[];
  /** The provider's own columns, between the common ones and Actions. */
  extraColumns: (t: Translate) => DuncitColumn<NumberRow>[];
  /** One row's actions menu. */
  actionsOf: (row: NumberRow) => ActionsMenuItem[];
  toolbarActions?: ReactNode;
}

/** A provider's numbers: who each is, whether it is ready, the bots on it, and what can be done with it. */
export default function NumbersTable({ provider, rows, extraColumns, actionsOf, toolbarActions }: Readonly<Props>) {
  const { t } = useTranslation();
  const columns = useMemo<DuncitColumn<NumberRow>[]>(
    () => [
      ...numberColumns(t),
      ...extraColumns(t),
      {
        field: 'actions',
        headerName: t('shell.common.actions'),
        width: 90,
        type: 'actions',
        cellRenderer: (row) => <ActionsMenu buttonLabel={t('agents.whatsappBots.numbers.actionsFor', { vars: { number: row.label } })} actions={actionsOf(row)} />,
      },
    ],
    [t, extraColumns, actionsOf],
  );
  const fetchRows = useMemo(() => clientTableFetch(rows, searchOfNumber, columns), [rows, columns]);
  return (
    <DuncitTable<NumberRow>
      ariaLabel={t('agents.whatsappBots.numbers.title')}
      tableId={`agents-${provider.toLowerCase()}-numbers`}
      columns={columns}
      fetchRows={fetchRows}
      getRowId={numberRowId}
      toolbarActions={toolbarActions}
      emptyText={t('agents.whatsappBots.numbers.empty')}
    />
  );
}
