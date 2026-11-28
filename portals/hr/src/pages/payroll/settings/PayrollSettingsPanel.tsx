import { useMutation, useQuery } from '@apollo/client/react';
import { QueryGuard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { useHrWrite } from '../../../lib/useHrWrite';
import { HR_PAYROLL_SETTINGS, UPDATE_HR_PAYROLL_SETTINGS } from '../queries';
import { PayrollSettingsForm, type PayrollSettingsFormValues } from './payroll-settings-form';

/** HR > Payroll > Settings. */
export default function PayrollSettingsPanel() {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery(HR_PAYROLL_SETTINGS, { fetchPolicy: 'cache-and-network' });
  const [save] = useMutation(UPDATE_HR_PAYROLL_SETTINGS, { refetchQueries: [HR_PAYROLL_SETTINGS] });
  const write = useHrWrite();

  const submit = async (input: PayrollSettingsFormValues) =>
    (await write('updateHrPayrollSettings', async () => (await save({ variables: { input } })).data?.updateHrPayrollSettings, 'hrOps.payroll.settings.saved')) !== null;

  return (
    <QueryGuard loading={loading && !data} error={data ? undefined : error} errorText={t('hrOps.common.loadFailed')}>
      {data && <PayrollSettingsForm settings={data.hrPayrollSettings} onSubmit={submit} />}
    </QueryGuard>
  );
}
