import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useMutation } from '@apollo/client/react';
import { useHrWrite } from '../../../lib/useHrWrite';
import {
  APPROVE_HR_PAYROLL_RUN,
  DELETE_HR_PAYROLL_RUN,
  HR_PAYROLL_RUN_HISTORY,
  RECOMPUTE_HR_PAYROLL_RUN,
  RETURN_HR_PAYROLL_RUN,
  type PayrollRunDetail,
} from '../queries';

export interface RunActionsApi {
  busy: boolean;
  recompute: () => Promise<boolean>;
  approve: (note: string) => Promise<boolean>;
  sendBack: (note: string) => Promise<boolean>;
  remove: () => Promise<boolean>;
}

const withHistory = { refetchQueries: [HR_PAYROLL_RUN_HISTORY] };

/**
 * HR's moves on a run. Recompute and approve send the revision the page shows,
 * so numbers someone changed a moment ago are refused rather than signed off;
 * each answer carries the run back, which updates the page through the cache.
 */
export function useRunActions(run: PayrollRunDetail, onLinesChanged: () => void): RunActionsApi {
  const write = useHrWrite();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [recomputeRun] = useMutation(RECOMPUTE_HR_PAYROLL_RUN, withHistory);
  const [approveRun] = useMutation(APPROVE_HR_PAYROLL_RUN, withHistory);
  const [returnRun] = useMutation(RETURN_HR_PAYROLL_RUN, withHistory);
  const [deleteRun] = useMutation(DELETE_HR_PAYROLL_RUN);
  const id = run.id;
  const revision = run.revision;

  const act = async (action: string, mutate: () => Promise<unknown>, successKey: string) => {
    setBusy(true);
    try {
      return (await write(action, async () => (await mutate()) ?? null, successKey)) !== null;
    } finally {
      setBusy(false);
    }
  };

  return {
    busy,
    recompute: async () => {
      const done = await act('recomputeHrPayrollRun', async () => (await recomputeRun({ variables: { id, expected_revision: revision } })).data, 'hrOps.payroll.run.recomputed');
      if (done) onLinesChanged();
      return done;
    },
    approve: (note) =>
      act('approveHrPayrollRun', async () => (await approveRun({ variables: { id, expected_revision: revision, note: note || null } })).data, 'hrOps.payroll.run.approved'),
    sendBack: (note) => act('returnHrPayrollRun', async () => (await returnRun({ variables: { id, note } })).data, 'hrOps.payroll.run.returned'),
    remove: async () => {
      const done = await act('deleteHrPayrollRun', async () => (await deleteRun({ variables: { id } })).data, 'hrOps.payroll.run.deleted');
      if (done) navigate('/payroll', { replace: true });
      return done;
    },
  };
}
