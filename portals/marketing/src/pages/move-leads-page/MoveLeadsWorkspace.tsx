import { useCallback, useRef, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Box, Paper } from '@mui/material';
import type { PortalTourStep } from '@duncit/ui';
import { ConfirmDialog, notify } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import type { Translate } from '@duncit/shell';
import RunsGuide from '../activity-page/RunsGuide';
import type { CrmLeadType } from '../leads-shared/types';
import { LEAD_TYPE_LABEL } from './copy';
import MoveLeadsForm, { toMoveInput, type MoveLeadsSubmit } from './move-leads-form';
import MoveLeadsTable from './MoveLeadsTable';
import MoveResult from './MoveResult';
import { MOVE_CRM_LEADS, type CrmLeadMoveResult, type CrmLeadToMove } from './queries';

const TOUR_ID = 'marketing.moveLeads';

const tourSteps = (t: Translate): PortalTourStep[] => [
  { anchor: 'move-leads-form', title: t('marketing.moveLeads.tourFormTitle'), body: t('marketing.moveLeads.tourFormBody') },
  { anchor: 'move-leads-table', title: t('marketing.moveLeads.tourTableTitle'), body: t('marketing.moveLeads.tourTableBody') },
];

/** The form, the leads of its From type with tick boxes, the yes-or-no, and how the move went. */
export default function MoveLeadsWorkspace() {
  const { t } = useTranslation();
  const [from, setFrom] = useState<CrmLeadType>('VENUE_LEAD');
  const [selected, setSelected] = useState<CrmLeadToMove[]>([]);
  const [pending, setPending] = useState<MoveLeadsSubmit | null>(null);
  const [result, setResult] = useState<CrmLeadMoveResult | null>(null);
  const refetchRef = useRef<(() => void) | null>(null);
  const clearRef = useRef<(() => void) | null>(null);
  const [moveLeads, { loading }] = useMutation<{ moveCrmLeads: CrmLeadMoveResult }>(MOVE_CRM_LEADS);

  const changeFrom = useCallback((next: CrmLeadType) => {
    setFrom(next);
    setSelected([]);
  }, []);
  const ask = useCallback((values: MoveLeadsSubmit) => {
    setResult(null);
    setPending(values);
  }, []);

  const confirm = async (values: MoveLeadsSubmit) => {
    try {
      const { data } = await moveLeads({ variables: { input: toMoveInput(values, selected.map((row) => row.id)) } });
      /* v8 ignore next -- Apollo rejects a failed mutation, so a resolved one always carries data */
      if (!data) return;
      const outcome = data.moveCrmLeads;
      setResult(outcome);
      notify(
        t('marketing.moveLeads.result', { vars: { moved: String(outcome.moved), skipped: String(outcome.skipped), failed: String(outcome.failed) } }),
        outcome.failed > 0 ? 'warning' : 'success'
      );
      clearRef.current?.();
      setSelected([]);
      refetchRef.current?.();
    } catch (err) {
      notify(parseApiError(err), 'error');
    } finally {
      setPending(null);
    }
  };

  return (
    <>
      <RunsGuide
        id={TOUR_ID}
        summary={t('marketing.moveLeads.introSummary')}
        steps={[t('marketing.moveLeads.introStep1'), t('marketing.moveLeads.introStep2'), t('marketing.moveLeads.introStep3')]}
        tour={tourSteps(t)}
      />
      <Paper variant="outlined" sx={{ p: 2 }} data-tour="move-leads-form">
        <MoveLeadsForm busy={loading} selectedCount={selected.length} onFromChange={changeFrom} onSubmit={ask} />
      </Paper>
      {result && <MoveResult result={result} onClose={() => setResult(null)} />}
      <Box data-tour="move-leads-table" data-testid="move-leads-board">
        <MoveLeadsTable from={from} onSelect={setSelected} refetchRef={refetchRef} clearRef={clearRef} />
      </Box>
      {pending && (
        <ConfirmDialog
          open
          title={t('marketing.moveLeads.confirmTitle', { count: selected.length })}
          message={t('marketing.moveLeads.confirmBody', { vars: { from: t(LEAD_TYPE_LABEL[pending.from]), to: t(LEAD_TYPE_LABEL[pending.to]) } })}
          confirmLabel={t('marketing.moveLeads.confirm')}
          busyLabel={t('marketing.moveLeads.moving')}
          loading={loading}
          onClose={() => setPending(null)}
          onConfirm={() => confirm(pending)}
        />
      )}
    </>
  );
}
