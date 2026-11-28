import { useCallback } from 'react';
import { useQuery } from '@apollo/client/react';
import { fireAndForget, logs } from '@duncit/logs';
import { FINANCE_PAYROLL_RUN, FINANCE_PAYROLL_SETTINGS, type PayrollRunDetail } from '../queries';

interface RunData {
  hrPayrollRun: PayrollRunDetail | null;
}

interface SettingsData {
  hrPayrollSettings: { payouts_configured: boolean };
}

/**
 * The run and whether RazorpayX payouts are set up. Until the settings answer,
 * payouts read as configured, so the "not set up" banner never flashes on a
 * console where they are — the server refuses a release either way.
 */
export function usePayrollRun(runId: string | undefined) {
  const runQuery = useQuery<RunData>(FINANCE_PAYROLL_RUN, { variables: { id: runId }, skip: !runId, fetchPolicy: 'cache-and-network' });
  const settingsQuery = useQuery<SettingsData>(FINANCE_PAYROLL_SETTINGS, { fetchPolicy: 'cache-and-network' });
  const { refetch } = runQuery;

  const refresh = useCallback(() => fireAndForget(refetch(), logs.portal.finance, 'PayrollRunPage', 'refresh'), [refetch]);

  return {
    run: runQuery.data?.hrPayrollRun ?? null,
    loading: runQuery.loading,
    error: runQuery.error,
    payoutsConfigured: settingsQuery.data ? settingsQuery.data.hrPayrollSettings.payouts_configured : true,
    refresh,
  };
}
