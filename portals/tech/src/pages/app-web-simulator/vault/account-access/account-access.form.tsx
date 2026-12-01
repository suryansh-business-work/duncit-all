import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { Alert } from '@mui/material';
import { RhfSelect } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import FormGrid, { Cell } from '../../settings/forms/FormGrid';
import PeopleField from '../../settings/forms/PeopleField';
import { resolverOf, useRuleMessages } from '../../settings/forms/rules';
import { useRoles } from '../../settings/forms/useRoles';
import type { AccountRow } from '../queries';
import { accountAccessSchema, toAccountAccessForm, type AccountAccessForm } from './account-access.types';

interface Props {
  account: AccountRow;
  busy: boolean;
  onSubmit: (values: AccountAccessForm) => void;
  onCancel: () => void;
}

/** Who owns an account, and who may sign in with it. */
export default function AccountAccessFormBody({ account, busy, onSubmit, onCancel }: Readonly<Props>) {
  const { t } = useTranslation();
  const messages = useRuleMessages();
  const { options: roles } = useRoles();
  const schema = useMemo(() => accountAccessSchema(messages), [messages]);
  const names = useMemo(() => ({ [account.owner_id]: account.owner_name }), [account.owner_id, account.owner_name]);
  const { control, handleSubmit } = useForm<AccountAccessForm, unknown, AccountAccessForm>({
    resolver: resolverOf(schema),
    defaultValues: toAccountAccessForm(account),
  });
  return (
    <FormGrid onSubmit={handleSubmit(onSubmit)} submitLabel={t('shell.common.save')} busy={busy} onCancel={onCancel}>
      <Cell wide>
        <Alert severity="info">{t('simulatorAdmin.vault.accessNote')}</Alert>
      </Cell>
      <Cell wide>
        <PeopleField control={control} name="owner" label={t('simulatorAdmin.vault.owner')} hint={t('simulatorAdmin.people.hint')} names={names} single />
      </Cell>
      <Cell wide>
        <PeopleField control={control} name="authorized_user_ids" label={t('simulatorAdmin.vault.people')} hint={t('simulatorAdmin.people.hint')} names={names} />
      </Cell>
      <Cell wide>
        <RhfSelect control={control} name="authorized_roles" label={t('simulatorAdmin.vault.roles')} hint={t('simulatorAdmin.vault.rolesHint')} options={roles} multiple />
      </Cell>
    </FormGrid>
  );
}
