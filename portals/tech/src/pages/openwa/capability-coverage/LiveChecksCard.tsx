import { useMemo, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Card, CardContent, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { notifySuccess, useConfirm } from '@duncit/dialogs';
import { clientTableFetch, DuncitTable, type DuncitColumn } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import { OPENWA_LIVE_CHECKS, type LiveCheckRow } from '../queries';
import { useAction, VERIFICATION_COLORS, verificationLabel } from '../shared';

const searchOf = (row: LiveCheckRow) => [row.op, row.tool, row.message].filter(Boolean).join(' ');
const rowId = (row: LiveCheckRow) => row.op;

/** Run every safe read against the live gateway, keep each result as that capability's last test, and show them. */
export default function LiveChecksCard({ onDone }: Readonly<{ onDone: () => void }>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const [check] = useMutation(OPENWA_LIVE_CHECKS);
  const { run, pending } = useAction();
  const [results, setResults] = useState<LiveCheckRow[] | null>(null);
  const columns = useMemo<DuncitColumn<LiveCheckRow>[]>(
    () => [
      { field: 'op', headerName: t('openwa.coverage.op'), type: 'text', width: 280, valueGetter: (row) => row.op },
      { field: 'tool', headerName: t('openwa.coverage.tool'), type: 'text', width: 240, valueGetter: (row) => row.tool ?? '' },
      {
        field: 'verification', headerName: t('openwa.coverage.verification'), type: 'text', width: 180, valueGetter: (row) => verificationLabel(row.verification, t),
        cellRenderer: (row) => <StatusChip size="small" status={row.verification} label={verificationLabel(row.verification, t)} colorMap={VERIFICATION_COLORS} />,
      },
      { field: 'http_status', headerName: t('openwa.coverage.httpStatus'), type: 'number', width: 110, valueGetter: (row) => row.http_status ?? '' },
      { field: 'message', headerName: t('openwa.coverage.message'), type: 'text', flex: 1, minWidth: 240, valueGetter: (row) => row.message },
    ],
    [t]
  );
  const fetchRows = useMemo(() => clientTableFetch(results ?? [], searchOf, columns), [results, columns]);

  const start = async () => {
    const ok = await confirm({ title: t('openwa.coverage.liveTitle'), message: t('openwa.coverage.liveMessage'), confirmLabel: t('openwa.coverage.liveRun') });
    if (!ok) return;
    const answer = await run('live', () => check(), '');
    const rows = answer?.data?.runOpenwaLiveChecks;
    if (!rows) return;
    setResults(rows);
    const verified = rows.filter((row) => row.verification === 'VERIFIED').length;
    notifySuccess(t('openwa.coverage.liveDone', { vars: { verified, total: rows.length } }));
    onDone();
  };

  return (
    <Card variant="outlined">
      <CardContent>
        <Stack spacing={1.5}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' } }}>
            <div>
              <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
                {t('openwa.coverage.liveChecks')}
              </Typography>
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                {t('openwa.coverage.liveHint')}
              </Typography>
            </div>
            <DuncitButton variant="outlined" loading={pending === 'live'} onClick={start}>
              {t('openwa.coverage.liveRun')}
            </DuncitButton>
          </Stack>
          {results ? (
            <DuncitTable<LiveCheckRow>
              ariaLabel={t('openwa.coverage.liveChecks')}
              tableId="tech-openwa-live-checks"
              columns={columns}
              fetchRows={fetchRows}
              getRowId={rowId}
              emptyText={t('openwa.coverage.liveEmpty')}
              searchPlaceholder={t('openwa.coverage.searchRows')}
            />
          ) : null}
        </Stack>
      </CardContent>
    </Card>
  );
}
