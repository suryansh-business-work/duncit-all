import type { Control } from 'react-hook-form';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { optionsOf } from '../../../shared/labels';
import { AUTH_TYPE_KEY } from '../../../vault/labels';
import { Cell } from '../../forms/FormGrid';
import { useRoles } from '../../forms/useRoles';
import type { ApplicationForm } from './application.types';

/** How people sign in to the application, and which roles may open it here. */
export default function SignInSection({ control }: Readonly<{ control: Control<ApplicationForm> }>) {
  const { t } = useTranslation();
  const { options: roles } = useRoles();
  return (
    <>
      <Cell>
        <RhfSelect control={control} name="auth_types" label={t('simulatorAdmin.applications.authTypes')} hint={t('simulatorAdmin.applications.authTypesHint')} options={optionsOf(AUTH_TYPE_KEY, t)} multiple />
      </Cell>
      <Cell>
        <RhfTextField control={control} name="login_path" label={t('simulatorAdmin.applications.loginPath')} hint={t('simulatorAdmin.applications.loginPathHint')} />
      </Cell>
      <Cell>
        <RhfTextField control={control} name="storage_key" label={t('simulatorAdmin.applications.storageKey')} hint={t('simulatorAdmin.applications.storageKeyHint')} />
      </Cell>
      <Cell>
        <RhfTextField control={control} name="graphql_url" label={t('simulatorAdmin.applications.graphqlUrl')} hint={t('simulatorAdmin.applications.graphqlUrlHint')} />
      </Cell>
      <Cell wide>
        <RhfSelect control={control} name="allowed_roles" label={t('simulatorAdmin.applications.allowedRoles')} hint={t('simulatorAdmin.applications.allowedRolesHint')} options={roles} multiple />
      </Cell>
    </>
  );
}
