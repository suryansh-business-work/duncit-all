import { useApolloClient, useMutation } from '@apollo/client/react';
import type { PayrollAdjustmentValues } from '@duncit/forms/schemas';
import { downloadBase64File } from '@duncit/utils';
import { useHrWrite } from '../../../lib/useHrWrite';
import {
  ADD_HR_PAYROLL_ADJUSTMENT,
  HOLD_HR_PAYROLL_LINE,
  HR_PAYROLL_RUN,
  HR_PAYROLL_RUN_HISTORY,
  HR_PAYSLIP_PDF,
  REMOVE_HR_PAYROLL_ADJUSTMENT,
  UNHOLD_HR_PAYROLL_LINE,
  type PayrollLineDetail,
} from '../queries';

export interface LineActionsApi {
  addAdjustment: (values: PayrollAdjustmentValues) => Promise<boolean>;
  removeAdjustment: (adjustmentId: string) => Promise<boolean>;
  hold: (reason: string) => Promise<boolean>;
  unhold: () => Promise<boolean>;
  previewPayslip: () => Promise<boolean>;
}

/** A change to one salary moves the run's totals and history too. */
const withRun = { refetchQueries: [HR_PAYROLL_RUN, HR_PAYROLL_RUN_HISTORY] };

/**
 * HR's changes to one salary in a draft, and its payslip as a PDF. Each change
 * answers with the salary, which repaints the drawer through the cache and the
 * grid's row through `onLineChanged`.
 */
export function useLineActions(line: PayrollLineDetail, fileName: string, onLineChanged: (line: PayrollLineDetail) => void): LineActionsApi {
  const client = useApolloClient();
  const write = useHrWrite();
  const [add] = useMutation(ADD_HR_PAYROLL_ADJUSTMENT, withRun);
  const [remove] = useMutation(REMOVE_HR_PAYROLL_ADJUSTMENT, withRun);
  const [holdLine] = useMutation(HOLD_HR_PAYROLL_LINE, withRun);
  const [unholdLine] = useMutation(UNHOLD_HR_PAYROLL_LINE, withRun);
  const lineId = line.id;

  const change = async (action: string, mutate: () => Promise<PayrollLineDetail | undefined>, successKey: string) => {
    const changed = await write(action, mutate, successKey);
    if (changed) onLineChanged(changed);
    return changed !== null;
  };

  return {
    addAdjustment: ({ label, type, amount, note }) =>
      change(
        'addHrPayrollAdjustment',
        async () => (await add({ variables: { line_id: lineId, input: { label, type, amount, note: note || null } } })).data?.addHrPayrollAdjustment,
        'hrOps.payroll.line.adjustmentAdded'
      ),
    removeAdjustment: (adjustmentId) =>
      change(
        'removeHrPayrollAdjustment',
        async () => (await remove({ variables: { line_id: lineId, adjustment_id: adjustmentId } })).data?.removeHrPayrollAdjustment,
        'hrOps.payroll.line.adjustmentRemoved'
      ),
    hold: (reason) => change('holdHrPayrollLine', async () => (await holdLine({ variables: { line_id: lineId, reason } })).data?.holdHrPayrollLine, 'hrOps.payroll.line.held'),
    unhold: () => change('unholdHrPayrollLine', async () => (await unholdLine({ variables: { line_id: lineId } })).data?.unholdHrPayrollLine, 'hrOps.payroll.line.unheld'),
    previewPayslip: async () =>
      (await write(
        'hrPayslipPdfBase64',
        async () => {
          const { data } = await client.query({ query: HR_PAYSLIP_PDF, variables: { line_id: lineId }, fetchPolicy: 'network-only' });
          if (!data?.hrPayslipPdfBase64) throw new Error('EMPTY_PAYSLIP_PDF');
          downloadBase64File(data.hrPayslipPdfBase64, fileName, 'application/pdf');
          return true;
        },
        'hrOps.payroll.line.payslipReady'
      )) !== null,
  };
}
