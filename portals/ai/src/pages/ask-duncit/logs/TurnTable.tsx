import { useCallback, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useApolloClient } from '@apollo/client/react';
import { Chip, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { DuncitTable, dateColumn, useApolloTableFetch, type DuncitColumn } from '@duncit/table';
import { useTranslation } from '@duncit/shell';
import { tokens, usd } from '../../../lib/usd';
import { ASK_DUNCIT_TURN_TABLE } from '../shared/accessQueries';
import type { TurnRow } from '../shared/accessTypes';
import { OUTCOME_COLOR, OUTCOME_KEY, OUTCOMES, type Outcome } from '../shared/labels';
import TurnDrawer from './TurnDrawer';

const isOutcome = (value: string | null): value is Outcome => (OUTCOMES as readonly string[]).includes(value ?? '');

/**
 * One row per question: who asked, what was answered, how it ended, what ran.
 * The outcome and the person are in the address, so a filtered list can be
 * linked to (User Access opens it on one person).
 */
export default function TurnTable() {
  const { t } = useTranslation();
  const client = useApolloClient();
  const [params, setParams] = useSearchParams();
  const asked = params.get('outcome');
  const outcome = isOutcome(asked) ? asked : null;
  const userId = params.get('user');
  const fetchRows = useApolloTableFetch<TurnRow>(client, ASK_DUNCIT_TURN_TABLE, 'askDuncitTurnTable', { extraVariables: { outcome, userId } }, [outcome, userId]);
  const [openId, setOpenId] = useState<string | null>(null);

  const setParam = (key: 'outcome' | 'user', value: string) => {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true }
    );
  };

  const columns = useMemo<DuncitColumn<TurnRow>[]>(
    () => [
      dateColumn<TurnRow>({ field: 'created_at', headerName: t('ai.askDuncit.col.when'), width: 165 }),
      {
        field: 'question',
        type: 'text',
        headerName: t('ai.askDuncit.logs.question'),
        flex: 1,
        minWidth: 300,
        sortable: false,
        filterable: false,
        valueGetter: (row) => row.question,
        cellRenderer: (row) => (
          <Stack>
            <Typography variant="body2" noWrap title={row.question}>
              {row.question || t('ai.askDuncit.logs.noQuestion')}
            </Typography>
            <Typography variant="caption" noWrap title={row.answer} sx={{ color: 'text.secondary' }}>
              {row.answer}
            </Typography>
          </Stack>
        ),
      },
      {
        field: 'outcome',
        type: 'text',
        headerName: t('ai.askDuncit.logs.outcomeLabel'),
        width: 150,
        sortable: false,
        filterable: false,
        valueGetter: (row) => t(OUTCOME_KEY[row.outcome]),
        cellRenderer: (row) => <Chip size="small" color={OUTCOME_COLOR[row.outcome]} label={t(OUTCOME_KEY[row.outcome])} />,
      },
      { field: 'user_name', type: 'text', headerName: t('ai.askDuncit.col.user'), width: 150, sortable: false, filterable: false, valueGetter: (row) => row.user_name || row.user_id },
      { field: 'role_key', type: 'text', headerName: t('ai.askDuncit.col.role'), width: 130, sortable: false, filterable: false, valueGetter: (row) => row.role_key || '—' },
      { field: 'surface', type: 'text', headerName: t('ai.askDuncit.col.surface'), width: 90, sortable: false, filterable: false, valueGetter: (row) => row.surface || '—' },
      { field: 'tools', type: 'text', headerName: t('ai.askDuncit.logs.tools'), width: 200, sortable: false, filterable: false, valueGetter: (row) => row.tools.join(', ') || '—' },
      { field: 'confidence', type: 'number', headerName: t('ai.askDuncit.logs.confidence'), width: 115, valueGetter: (row) => row.confidence, cellRenderer: (row) => (row.confidence === null ? '—' : `${Math.round(row.confidence * 100)}%`) },
      { field: 'feedback.rating', type: 'enum', headerName: t('ai.askDuncit.col.feedback'), width: 110, sortable: false, options: [{ value: 'UP', label: 'UP' }, { value: 'DOWN', label: 'DOWN' }], valueGetter: (row) => row.feedback_rating ?? '—' },
      { field: 'latency_ms', type: 'number', headerName: t('ai.askDuncit.col.latency'), width: 115, valueGetter: (row) => row.latency_ms },
      { field: 'cost_usd', type: 'number', headerName: t('ai.askDuncit.col.cost'), width: 140, filterable: false, valueGetter: (row) => row.cost_usd, cellRenderer: (row) => `${usd(row.cost_usd)} · ${tokens(row.tokens)}` },
      { field: 'model', type: 'text', headerName: t('ai.askDuncit.col.model'), width: 130, valueGetter: (row) => row.model || '—' },
    ],
    [t]
  );
  const getRowId = useCallback((row: TurnRow) => row.id, []);

  return (
    <>
      <Stack direction="row" sx={{ flexWrap: 'wrap', alignItems: 'center', gap: 1.5, mb: 2 }}>
        <TextField select size="small" label={t('ai.askDuncit.logs.outcomeFilter')} value={outcome ?? ''} onChange={(e) => setParam('outcome', e.target.value)} sx={{ minWidth: 200 }} slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}>
          <MenuItem value="">{t('ai.askDuncit.logs.allOutcomes')}</MenuItem>
          {OUTCOMES.map((value) => (
            <MenuItem key={value} value={value}>
              {t(OUTCOME_KEY[value])}
            </MenuItem>
          ))}
        </TextField>
        {userId && <Chip label={t('ai.askDuncit.logs.onlyPerson', { vars: { name: params.get('name') || userId } })} onDelete={() => setParam('user', '')} />}
      </Stack>
      <DuncitTable
        key={`${outcome ?? 'all'}-${userId ?? 'all'}`}
        tableId="ai.askDuncit.turns"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        onRowClick={(row) => setOpenId(row.id)}
        defaultSort={{ field: 'created_at', dir: 'desc' }}
        emptyText={t('ai.askDuncit.logs.emptyQuestions')}
      />
      <TurnDrawer turnId={openId} onClose={() => setOpenId(null)} />
    </>
  );
}
