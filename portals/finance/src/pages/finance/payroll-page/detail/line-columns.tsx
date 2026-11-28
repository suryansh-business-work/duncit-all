import { Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { EM_DASH, type DuncitColumn } from '@duncit/table';
import { HR_PAYOUT_STATUSES, HR_PAYOUT_STATUS_KEYS, formatCurrency, type HrPayrollRunStatus } from '@duncit/utils';
import type { useTranslation } from '@duncit/app-settings';
import { HeldChip, PayoutStatusChip } from '../payroll-chips';
import type { PayrollLineRow } from '../queries';
import { lineActionOf } from './line-action';

type Translate = ReturnType<typeof useTranslation>['t'];

export interface LineColumnContext {
  t: Translate;
  runStatus: HrPayrollRunStatus;
  /** A Finance Manager or Super Admin; anyone else sees no actions. */
  canAct: boolean;
  /** A payout request is in flight, or payouts are not set up: the buttons stay visible but cannot be pressed. */
  locked: boolean;
  /** The approver may not pay a held salary in the run they approved. */
  isApprover: boolean;
  onRetry: (line: PayrollLineRow) => void;
  onPayHeld: (line: PayrollLineRow) => void;
}

const caption = (text: string | null | undefined) => (
  <Typography variant="caption" component="span" sx={{ color: 'text.secondary' }}>
    {text}
  </Typography>
);

/** The salaries of one run. Only employee name and net pay sort; only the payout status filters (the server's table contract). */
export function buildLineColumns(ctx: LineColumnContext): DuncitColumn<PayrollLineRow>[] {
  const { t, runStatus, canAct, locked, isApprover, onRetry, onPayHeld } = ctx;
  const payoutLabel = (line: PayrollLineRow) =>
    line.payout ? t(HR_PAYOUT_STATUS_KEYS[line.payout.status]) : t('financePayroll.lines.notSent');

  const renderActions = (line: PayrollLineRow) => {
    const action = lineActionOf(line, runStatus);
    if (!canAct || action === 'NONE') return EM_DASH;
    if (action === 'PAY_HELD') {
      return (
        <DuncitButton size="small" variant="outlined" disabled={locked || isApprover} onClick={() => onPayHeld(line)}>
          {t('financePayroll.lines.payHeld')}
        </DuncitButton>
      );
    }
    return (
      <DuncitButton size="small" variant="contained" disabled={locked} onClick={() => onRetry(line)}>
        {action === 'REFRESH' ? t('financePayroll.lines.refresh') : t('financePayroll.lines.retry')}
      </DuncitButton>
    );
  };

  return [
    {
      field: 'employee_name',
      headerName: t('financePayroll.lines.colEmployee'),
      flex: 1,
      minWidth: 200,
      type: 'text',
      filterable: false,
      cellRenderer: (line: PayrollLineRow) => (
        <Stack component="span" sx={{ lineHeight: 1.2 }}>
          <Typography variant="body2" component="span" sx={{ fontWeight: 700 }}>
            {line.employee_name}
          </Typography>
          {caption([line.employee_code, line.department].filter(Boolean).join(' · '))}
        </Stack>
      ),
      valueGetter: (line) => `${line.employee_name} ${line.employee_code}`,
    },
    {
      field: 'bank_last4',
      headerName: t('financePayroll.lines.colBank'),
      width: 150,
      type: 'text',
      sortable: false,
      filterable: false,
      valueGetter: (line) => (line.bank_last4 ? t('financePayroll.lines.bankEnding', { vars: { last4: line.bank_last4 } }) : EM_DASH),
    },
    { field: 'bank_ifsc', headerName: t('financePayroll.lines.colIfsc'), width: 140, type: 'text', sortable: false, filterable: false, valueGetter: (line) => line.bank_ifsc || EM_DASH },
    { field: 'net', headerName: t('financePayroll.lines.colNet'), width: 150, type: 'number', filterable: false, valueGetter: (line) => formatCurrency(line.net, line.currency, 2) },
    {
      field: 'hold',
      headerName: t('financePayroll.lines.colHold'),
      minWidth: 200,
      type: 'text',
      sortable: false,
      filterable: false,
      cellRenderer: (line: PayrollLineRow) =>
        line.hold ? (
          <Stack component="span" sx={{ alignItems: 'flex-start', lineHeight: 1.2 }}>
            <HeldChip />
            {caption(line.hold.note)}
          </Stack>
        ) : (
          EM_DASH
        ),
      valueGetter: (line) => line.hold?.note ?? EM_DASH,
    },
    {
      field: 'payout_status',
      headerName: t('financePayroll.lines.colPayout'),
      width: 170,
      type: 'enum',
      sortable: false,
      options: HR_PAYOUT_STATUSES.map((value) => ({ value, label: t(HR_PAYOUT_STATUS_KEYS[value]) })),
      cellRenderer: (line: PayrollLineRow) =>
        line.payout ? (
          <Stack component="span" sx={{ alignItems: 'flex-start', lineHeight: 1.2 }}>
            <PayoutStatusChip status={line.payout.status} />
            {line.payout.attempt > 1 ? caption(t('financePayroll.lines.attempt', { vars: { count: line.payout.attempt } })) : null}
          </Stack>
        ) : (
          caption(payoutLabel(line))
        ),
      valueGetter: payoutLabel,
    },
    { field: 'utr', headerName: t('financePayroll.lines.colUtr'), width: 170, type: 'text', sortable: false, filterable: false, valueGetter: (line) => line.payout?.utr || EM_DASH },
    {
      field: 'failure_reason',
      headerName: t('financePayroll.lines.colFailure'),
      minWidth: 200,
      type: 'text',
      sortable: false,
      filterable: false,
      valueGetter: (line) => line.payout?.failure_reason || EM_DASH,
    },
    { field: 'actions', headerName: t('financePayroll.lines.colActions'), type: 'actions', width: 180, cellRenderer: renderActions },
  ];
}
