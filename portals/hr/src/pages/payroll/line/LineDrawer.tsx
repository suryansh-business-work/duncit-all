import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Divider, Drawer, Stack, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { DuncitIconButton } from '@duncit/buttons';
import { InfoRow, QueryGuard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { payrollMoney } from '../labels';
import { HR_PAYROLL_LINE, type PayrollLineDetail } from '../queries';
import IssueChips from '../run/IssueChips';
import AdjustmentList from './AdjustmentList';
import LineActions from './LineActions';
import LineBreakdown from './LineBreakdown';
import { LineAdjustmentForm } from './line-adjustment';
import { useLineActions } from './useLineActions';

interface Props {
  /** The salary to show; null keeps the drawer closed. */
  lineId: string | null;
  /** The run's `YYYY-MM`, for the payslip's file name. */
  month: string;
  /** True while the run is a draft. */
  editable: boolean;
  onClose: () => void;
  onLineChanged: (line: PayrollLineDetail) => void;
}

function LineBody({ line, month, editable, onLineChanged }: Readonly<Omit<Props, 'lineId' | 'onClose'> & { line: PayrollLineDetail }>) {
  const { t } = useTranslation();
  const [adding, setAdding] = useState(false);
  const actions = useLineActions(line, `payslip-${line.employee_code}-${month}.pdf`, onLineChanged);
  return (
    <Stack spacing={2}>
      <IssueChips issues={line.issues} />
      {line.hold && (
        <Alert severity="warning" data-testid="hr-line-hold-note">
          <strong>{t('hrOps.payroll.line.heldBy', { vars: { name: line.hold.by } })}</strong> {line.hold.note}
        </Alert>
      )}
      <LineActions line={line} editable={editable} actions={actions} onAddAdjustment={() => setAdding(true)} />
      {editable && adding && <LineAdjustmentForm currency={line.currency} onSubmit={actions.addAdjustment} onCancel={() => setAdding(false)} />}
      <Divider />
      <LineBreakdown line={line} />
      <AdjustmentList line={line} onRemove={editable ? actions.removeAdjustment : undefined} />
      <Stack spacing={0.75}>
        <InfoRow variant="split" label={t('hrOps.payroll.line.grossTotal')} value={payrollMoney(line.gross, line.currency)} />
        <InfoRow variant="split" label={t('hrOps.payroll.line.deductionsTotal')} value={payrollMoney(line.deductions_total, line.currency)} />
        <InfoRow variant="split" bold label={t('hrOps.payroll.line.netTotal')} value={payrollMoney(line.net, line.currency)} testId="hr-line-net" />
      </Stack>
    </Stack>
  );
}

/** One salary's full breakdown beside the run, with HR's draft-only changes and its payslip. */
export default function LineDrawer({ lineId, month, editable, onClose, onLineChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery(HR_PAYROLL_LINE, { variables: { id: lineId ?? '' }, skip: !lineId, fetchPolicy: 'cache-and-network' });
  const line = lineId && data?.hrPayrollLine.id === lineId ? data.hrPayrollLine : null;
  return (
    <Drawer anchor="right" open={!!lineId} onClose={onClose} slotProps={{ paper: { sx: { width: { xs: '100%', sm: 560 }, p: 3 }, role: 'dialog', 'aria-labelledby': 'hr-line-drawer-title' } }}>
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
        <Stack spacing={0.25} sx={{ minWidth: 0 }}>
          <Typography id="hr-line-drawer-title" variant="h6" component="h2">
            {line?.employee_name ?? t('hrOps.payroll.line.title')}
          </Typography>
          {line && (
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {[line.employee_code, line.job_title, line.department].filter(Boolean).join(' · ')}
            </Typography>
          )}
        </Stack>
        <DuncitIconButton aria-label={t('hrOps.common.close')} onClick={onClose} data-testid="hr-line-drawer-close">
          <CloseIcon />
        </DuncitIconButton>
      </Stack>
      <QueryGuard loading={loading && !line} error={line ? undefined : error} errorText={t('hrOps.payroll.line.loadFailed')}>
        {line && <LineBody line={line} month={month} editable={editable} onLineChanged={onLineChanged} />}
      </QueryGuard>
    </Drawer>
  );
}
