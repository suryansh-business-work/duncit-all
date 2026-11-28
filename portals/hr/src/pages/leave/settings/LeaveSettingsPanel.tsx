import { useMutation, useQuery } from '@apollo/client/react';
import { QueryGuard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { useHrWrite } from '../../../lib/useHrWrite';
import { HR_LEAVE_SETTINGS, UPDATE_HR_LEAVE_SETTINGS } from '../queries';
import { LeaveSettingsForm, type LeaveSettingsFormValues } from './leave-settings-form';

/** HR > Leave > Settings. */
export default function LeaveSettingsPanel() {
  const { t } = useTranslation();
  const write = useHrWrite();
  const { data, loading, error } = useQuery(HR_LEAVE_SETTINGS, { fetchPolicy: 'cache-and-network' });
  const [save] = useMutation(UPDATE_HR_LEAVE_SETTINGS, { refetchQueries: [HR_LEAVE_SETTINGS] });

  const submit = async (input: LeaveSettingsFormValues) =>
    (await write('updateHrLeaveSettings', async () => (await save({ variables: { input } })).data?.updateHrLeaveSettings, 'hrOps.leave.settings.saved')) !== null;

  return (
    <QueryGuard loading={loading && !data} error={data ? undefined : error} errorText={t('hrOps.common.loadFailed')}>
      {data && <LeaveSettingsForm settings={data.hrLeaveSettings} onSubmit={submit} />}
    </QueryGuard>
  );
}
