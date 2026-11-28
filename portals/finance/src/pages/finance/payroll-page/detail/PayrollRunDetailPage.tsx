import { useParams } from 'react-router';
import { QueryGuard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import PayrollRunView from './PayrollRunView';
import { usePayrollRun } from './usePayrollRun';

/**
 * Finance › Payroll › one run — where HR's "waiting for release" email lands.
 * The guard covers the first read and a refusal (a run that does not exist,
 * or a seat that may not read payroll).
 */
export default function PayrollRunDetailPage() {
  const { runId } = useParams<{ runId: string }>();
  const { t } = useTranslation();
  const { run, loading, error, payoutsConfigured, refresh } = usePayrollRun(runId);

  return (
    <QueryGuard
      loading={loading && !run}
      error={error}
      notFound={!run}
      notFoundText={t('financePayroll.detail.notFound')}
      notFoundSeverity="warning"
      spinnerSx={{ p: 6 }}
    >
      {() => (run ? <PayrollRunView run={run} payoutsConfigured={payoutsConfigured} onChanged={refresh} /> : null)}
    </QueryGuard>
  );
}
