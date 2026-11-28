import { useState } from 'react';
import { Stack } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import PauseCircleIcon from '@mui/icons-material/PauseCircle';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import PlayCircleIcon from '@mui/icons-material/PlayCircle';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { fireAndForget, logs } from '@duncit/logs';
import NoteDialog from '../../../components/NoteDialog';
import type { PayrollLineDetail } from '../queries';
import type { LineActionsApi } from './useLineActions';

interface Props {
  line: PayrollLineDetail;
  editable: boolean;
  actions: LineActionsApi;
  onAddAdjustment: () => void;
}

/** Hold or release the salary and add an adjustment (draft only), and preview its payslip (always). */
export default function LineActions({ line, editable, actions, onAddAdjustment }: Readonly<Props>) {
  const { t } = useTranslation();
  const [holding, setHolding] = useState(false);
  const [busy, setBusy] = useState(false);
  const run = (action: string, work: () => Promise<boolean>) => {
    setBusy(true);
    fireAndForget(work().finally(() => setBusy(false)), logs.portal.hr, 'LineActions', action);
  };
  return (
    <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
      {editable && !line.hold && (
        <DuncitButton startIcon={<PauseCircleIcon />} color="warning" disabled={busy} onClick={() => setHolding(true)} data-testid="hr-line-hold">
          {t('hrOps.payroll.line.hold')}
        </DuncitButton>
      )}
      {editable && line.hold && (
        <DuncitButton startIcon={<PlayCircleIcon />} disabled={busy} onClick={() => run('unhold', actions.unhold)} data-testid="hr-line-unhold">
          {t('hrOps.payroll.line.unhold')}
        </DuncitButton>
      )}
      {editable && (
        <DuncitButton startIcon={<AddIcon />} disabled={busy} onClick={onAddAdjustment} data-testid="hr-line-add-adjustment">
          {t('hrOps.payroll.adjustment.open')}
        </DuncitButton>
      )}
      <DuncitButton startIcon={<PictureAsPdfIcon />} disabled={busy} onClick={() => run('payslip', actions.previewPayslip)} data-testid="hr-line-payslip">
        {t('hrOps.payroll.line.payslip')}
      </DuncitButton>
      <NoteDialog
        open={holding}
        id="hr-line-hold-dialog"
        title={t('hrOps.payroll.line.holdTitle', { vars: { name: line.employee_name } })}
        message={t('hrOps.payroll.line.holdMessage')}
        label={t('hrOps.payroll.line.holdReason')}
        required
        submitLabel={t('hrOps.payroll.line.hold')}
        onSubmit={actions.hold}
        onClose={() => setHolding(false)}
      />
    </Stack>
  );
}
