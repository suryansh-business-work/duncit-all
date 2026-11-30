import { useCallback, useRef, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Box, Paper, Stack } from '@mui/material';
import type { MutationMoveCrmLeadsArgs } from '@duncit/gql-types';
import { ConfirmDialog, notify, notifyError } from '@duncit/dialogs';
import { toMoveLeadsInput } from '@duncit/forms/schemas';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { PageHeader } from '@duncit/ui';
import { CRM_MOVE_LEAD_TYPE_KEY, parseApiError } from '@duncit/utils';
import type { CrmLeadEntityType } from '../../../api/crm.types';
import { MOVE_CRM_LEADS, type CrmLeadMoveResult, type CrmLeadToMove } from '../../../api/leadMove.gql';
import { MoveLeadsForm, moveLeadsDefaults, type MoveLeadsSubmit } from '../../../forms/move-leads';
import MoveLeadsGuide from './MoveLeadsGuide';
import MoveLeadsTable from './MoveLeadsTable';
import MoveResult from './MoveResult';

/**
 * Tools → Move leads: leads filed under the wrong lead type — a host saved as a
 * venue lead, a creator saved as a community — moved to the type they really
 * are. The form, the leads of its From type with tick boxes, the yes-or-no, and
 * how the move went.
 */
export default function MoveLeadsPage() {
  const { t } = useTranslation();
  const [from, setFrom] = useState<CrmLeadEntityType>(moveLeadsDefaults.from);
  const [selected, setSelected] = useState<CrmLeadToMove[]>([]);
  const [pending, setPending] = useState<MoveLeadsSubmit | null>(null);
  const [result, setResult] = useState<CrmLeadMoveResult | null>(null);
  const refetchRef = useRef<(() => void) | null>(null);
  const clearRef = useRef<(() => void) | null>(null);
  const [moveLeads, { loading }] = useMutation<{ moveCrmLeads: CrmLeadMoveResult }, MutationMoveCrmLeadsArgs>(MOVE_CRM_LEADS);

  const changeFrom = useCallback((next: CrmLeadEntityType) => {
    setFrom(next);
    setSelected([]);
  }, []);
  const ask = useCallback((values: MoveLeadsSubmit) => {
    setResult(null);
    setPending(values);
  }, []);

  const confirm = async (values: MoveLeadsSubmit) => {
    try {
      const { data } = await moveLeads({ variables: { input: toMoveLeadsInput(values, selected.map((row) => row.id)) } });
      const outcome = data?.moveCrmLeads;
      if (!outcome) throw new Error(t('crm.components.unexpectedError'));
      setResult(outcome);
      notify(
        t('crm.moveLeads.result', { vars: { moved: String(outcome.moved), skipped: String(outcome.skipped), failed: String(outcome.failed) } }),
        outcome.failed > 0 ? 'warning' : 'success'
      );
      clearRef.current?.();
      setSelected([]);
      refetchRef.current?.();
    } catch (err) {
      notifyError(parseApiError(err));
    } finally {
      setPending(null);
    }
  };

  return (
    <Stack spacing={2} data-testid="move-leads-page">
      <PageHeader title={t('crm.moveLeads.title')} subtitle={t('crm.moveLeads.subtitle')} />
      <MoveLeadsGuide />
      <Paper variant="outlined" sx={{ p: 2 }} data-tour="move-leads-form">
        <MoveLeadsForm busy={loading} selectedCount={selected.length} onFromChange={changeFrom} onSubmit={ask} />
      </Paper>
      {result ? <MoveResult result={result} onClose={() => setResult(null)} /> : null}
      <Box data-tour="move-leads-table" data-testid="move-leads-board">
        <MoveLeadsTable from={from} onSelect={setSelected} refetchRef={refetchRef} clearRef={clearRef} />
      </Box>
      {pending ? (
        <ConfirmDialog
          open
          title={t('crm.moveLeads.confirmTitle', { count: selected.length })}
          message={t('crm.moveLeads.confirmBody', { vars: { from: t(CRM_MOVE_LEAD_TYPE_KEY[pending.from]), to: t(CRM_MOVE_LEAD_TYPE_KEY[pending.to]) } })}
          confirmLabel={t('crm.moveLeads.confirm')}
          busyLabel={t('crm.moveLeads.moving')}
          loading={loading}
          onClose={() => setPending(null)}
          onConfirm={() => fireAndForget(confirm(pending), logs.portal.crm, 'MoveLeads', 'move')}
        />
      ) : null}
    </Stack>
  );
}
