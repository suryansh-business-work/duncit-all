import { useState } from 'react';
import { Stack } from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import DeleteIcon from '@mui/icons-material/Delete';
import RefreshIcon from '@mui/icons-material/Refresh';
import UndoIcon from '@mui/icons-material/Undo';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/app-settings';
import { fireAndForget, logs } from '@duncit/logs';
import { formatMonthKey } from '@duncit/utils';
import NoteDialog from '../../../components/NoteDialog';
import type { PayrollRunDetail } from '../queries';
import type { RunActionsApi } from './useRunActions';

interface Props {
  run: PayrollRunDetail;
  actions: RunActionsApi;
}

/**
 * What HR can do with the run as it stands: a draft is recomputed, approved
 * (never while its inputs changed since the last compute) or deleted; an
 * approved run can be sent back. Released and paid runs are Finance's.
 */
export default function RunActions({ run, actions }: Readonly<Props>) {
  const { t, locale } = useTranslation();
  const confirm = useConfirm();
  const [dialog, setDialog] = useState<'approve' | 'sendBack' | null>(null);
  const month = formatMonthKey(run.month, locale);

  const remove = async () => {
    const ok = await confirm({
      title: t('hrOps.payroll.run.deleteTitle'),
      message: t('hrOps.payroll.run.deleteConfirm', { vars: { month } }),
      confirmLabel: t('hrOps.payroll.run.delete'),
      destructive: true,
    });
    if (ok) await actions.remove();
  };

  if (run.status === 'DRAFT') {
    return (
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
        <DuncitButton startIcon={<RefreshIcon />} disabled={actions.busy} onClick={() => fireAndForget(actions.recompute(), logs.portal.hr, 'RunActions', 'recompute')} data-testid="hr-run-recompute">
          {t('hrOps.payroll.run.recompute')}
        </DuncitButton>
        <DuncitButton color="error" startIcon={<DeleteIcon />} disabled={actions.busy} onClick={() => fireAndForget(remove(), logs.portal.hr, 'RunActions', 'delete')} data-testid="hr-run-delete">
          {t('hrOps.payroll.run.delete')}
        </DuncitButton>
        <DuncitButton variant="contained" startIcon={<CheckCircleIcon />} disabled={actions.busy || run.needs_recompute} onClick={() => setDialog('approve')} data-testid="hr-run-approve">
          {t('hrOps.payroll.run.approve')}
        </DuncitButton>
        <NoteDialog
          open={dialog === 'approve'}
          id="hr-run-approve-dialog"
          title={t('hrOps.payroll.run.approveTitle', { vars: { month } })}
          message={t('hrOps.payroll.run.approveMessage')}
          label={t('hrOps.payroll.run.approveNote')}
          required={false}
          submitLabel={t('hrOps.payroll.run.approve')}
          onSubmit={actions.approve}
          onClose={() => setDialog(null)}
        />
      </Stack>
    );
  }

  if (run.status === 'APPROVED') {
    return (
      <>
        <DuncitButton startIcon={<UndoIcon />} disabled={actions.busy} onClick={() => setDialog('sendBack')} data-testid="hr-run-send-back">
          {t('hrOps.payroll.run.sendBack')}
        </DuncitButton>
        <NoteDialog
          open={dialog === 'sendBack'}
          id="hr-run-send-back-dialog"
          title={t('hrOps.payroll.run.sendBackTitle', { vars: { month } })}
          message={t('hrOps.payroll.run.sendBackMessage')}
          label={t('hrOps.payroll.run.sendBackNote')}
          required
          submitLabel={t('hrOps.payroll.run.sendBack')}
          onSubmit={actions.sendBack}
          onClose={() => setDialog(null)}
        />
      </>
    );
  }

  return null;
}
