import { useMemo } from 'react';
import { useWatch, type Control } from 'react-hook-form';
import { RhfSelect } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { Cell } from '../../settings/forms/FormGrid';
import { ENVIRONMENT_KEY, labelOf, optionsOf } from '../../shared/labels';
import { AUTH_TYPE_KEY } from '../labels';
import type { VaultApplication } from '../queries';
import type { AccountForm } from './account.types';

interface Props {
  control: Control<AccountForm>;
  applications: readonly VaultApplication[];
}

/** Where a new account belongs and how it signs in; an application offers only its own methods. */
export default function HomeFields({ control, applications }: Readonly<Props>) {
  const { t } = useTranslation();
  const chosen = useWatch({ control, name: 'application_id' });
  const methods = applications.find((application) => application.id === chosen)?.auth_types;
  const places = useMemo(
    () => applications.map(({ id, name, environment }) => ({ value: id, label: `${name} (${labelOf(ENVIRONMENT_KEY, environment, t)})` })),
    [applications, t],
  );
  const authTypes = optionsOf(AUTH_TYPE_KEY, t).map((option) => ({
    ...option,
    disabled: methods !== undefined && !methods.some((method) => method === option.value),
  }));
  return (
    <>
      <Cell>
        <RhfSelect control={control} name="application_id" label={t('simulatorAdmin.common.application')} hint={t('simulatorAdmin.vault.applicationHint')} options={places} required />
      </Cell>
      <Cell>
        <RhfSelect control={control} name="auth_type" label={t('simulatorAdmin.vault.method')} hint={t('simulatorAdmin.vault.methodHint')} options={authTypes} />
      </Cell>
    </>
  );
}
