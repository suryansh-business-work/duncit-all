import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Stack, Typography } from '@mui/material';
import LinkIcon from '@mui/icons-material/Link';
import LinkOffIcon from '@mui/icons-material/LinkOff';
import { useTranslation } from '@duncit/app-settings';
import { notifyError, notifySuccess, useConfirm } from '@duncit/dialogs';
import { DuncitTable, clientTableFetch, type DuncitColumn } from '@duncit/table';
import { ActionsMenu, QueryGuard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import type { Translate } from '../labels';
import { DETACH_TELEPHONY_NUMBER, TELEPHONY_APPS, TELEPHONY_NUMBERS, type NumberRow } from '../queries';
import AttachNumberDialog from './attach-number';

interface RowActions {
  onAttach: (row: NumberRow) => void;
  onDetach: (row: NumberRow) => void;
}

const answeredBy = (row: NumberRow, t: Translate) => row.app_name ?? row.remote_app_id ?? t('tech.environment.vobiz.numbers.unattached');

function columnsFor(t: Translate, actions: RowActions): DuncitColumn<NumberRow>[] {
  return [
    { field: 'number', headerName: t('tech.environment.vobiz.numbers.col.number'), type: 'text', flex: 1, minWidth: 160, valueGetter: (r) => r.number },
    { field: 'app_name', headerName: t('tech.environment.vobiz.numbers.col.app'), type: 'text', flex: 1, minWidth: 200, valueGetter: (r) => answeredBy(r, t) },
    {
      field: 'actions',
      headerName: t('tech.environment.vobiz.col.actions'),
      type: 'text',
      sortable: false,
      filterable: false,
      width: 90,
      cellRenderer: (r) => (
        <ActionsMenu
          buttonLabel={t('tech.environment.vobiz.actionsFor', { vars: { name: r.number } })}
          actions={[
            { key: 'attach', label: t('tech.environment.vobiz.numbers.attach'), icon: <LinkIcon fontSize="small" />, onClick: () => actions.onAttach(r) },
            { key: 'detach', label: t('tech.environment.vobiz.numbers.detach'), icon: <LinkOffIcon fontSize="small" />, onClick: () => actions.onDetach(r), disabled: !r.remote_app_id, destructive: true },
          ]}
        />
      ),
    },
  ];
}

/** Environment › Vobiz › Numbers: every number on the account, read live, and the application each one answers with. */
export default function NumbersPanel() {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const numbers = useQuery(TELEPHONY_NUMBERS, { fetchPolicy: 'cache-and-network' });
  const appsQuery = useQuery(TELEPHONY_APPS, { fetchPolicy: 'cache-first' });
  const [detach] = useMutation(DETACH_TELEPHONY_NUMBER, { refetchQueries: [TELEPHONY_NUMBERS, TELEPHONY_APPS] });
  const [attaching, setAttaching] = useState<string | null>(null);
  const rows = numbers.data?.telephonyNumbers;

  const columns = useMemo(() => {
    const onDetach = async (row: NumberRow) => {
      const ok = await confirm({
        title: t('tech.environment.vobiz.numbers.detachTitle', { vars: { number: row.number } }),
        message: t('tech.environment.vobiz.numbers.detachMessage', { vars: { number: row.number, app: answeredBy(row, t) } }),
        confirmLabel: t('tech.environment.vobiz.numbers.detach'),
        destructive: true,
      });
      if (!ok) return;
      try {
        await detach({ variables: { number: row.number, confirm: true } });
        notifySuccess(t('tech.environment.vobiz.numbers.detached', { vars: { number: row.number } }));
      } catch (error) {
        notifyError(parseApiError(error));
      }
    };
    return columnsFor(t, { onAttach: (row) => setAttaching(row.number), onDetach });
  }, [confirm, detach, t]);
  const fetchRows = useMemo(() => clientTableFetch(rows ?? [], (r) => `${r.number} ${answeredBy(r, t)}`, columns), [rows, columns, t]);

  return (
    <Stack spacing={1.5} data-testid="vobiz-numbers-panel">
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('tech.environment.vobiz.numbers.subtitle')}
      </Typography>
      <QueryGuard loading={numbers.loading && !rows} error={rows ? undefined : numbers.error} errorText={parseApiError(numbers.error)}>
        {rows ? (
          <DuncitTable<NumberRow>
            ariaLabel={t('tech.environment.vobiz.numbers.title')}
            tableId="tech-vobiz-numbers"
            columns={columns}
            fetchRows={fetchRows}
            getRowId={(r) => r.number}
            emptyText={t('tech.environment.vobiz.numbers.empty')}
          />
        ) : null}
      </QueryGuard>
      {attaching ? <AttachNumberDialog number={attaching} apps={appsQuery.data?.telephonyApps.apps ?? []} onClose={() => setAttaching(null)} /> : null}
    </Stack>
  );
}
