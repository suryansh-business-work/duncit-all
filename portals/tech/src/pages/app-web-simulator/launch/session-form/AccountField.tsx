import type { Control } from 'react-hook-form';
import { RhfSelect } from '@duncit/forms';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import type { SimulatorEnvironment, SimulatorSessionMode } from '@duncit/gql-types';
import { useLaunchAccounts } from '../accounts';
import type { LaunchApplication } from '../queries';
import { accountOptions } from './options';
import type { SessionValues } from './session.types';

interface Props {
  control: Control<SessionValues>;
  application: LaunchApplication | undefined;
  environment: SimulatorEnvironment;
  mode: SimulatorSessionMode;
}

/** Who the browser is signed in as: a saved account, or nobody. */
export default function AccountField({ control, application, environment, mode }: Readonly<Props>) {
  const { t } = useTranslation();
  const { allowed, accounts, error, loading } = useLaunchAccounts({ application_key: application?.key ?? '', environment, mode });
  const options = accountOptions(application, accounts, t);

  const hintOf = (): string => {
    if (!application) return t('simulator.launch.accountPickApplication');
    if (error) return parseApiError(error);
    if (loading) return t('simulator.launch.accountLoading');
    if (options.length === 0) return allowed ? t('simulator.launch.accountNone') : t('simulator.launch.accountNotAllowed');
    return t('simulator.launch.accountHint');
  };

  return (
    <RhfSelect control={control} name="account_id" label={t('simulator.session.account')} options={options} hint={hintOf()} disabled={options.length === 0} required />
  );
}
