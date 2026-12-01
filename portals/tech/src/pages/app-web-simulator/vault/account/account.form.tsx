import { useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import FormGrid, { Cell } from '../../settings/forms/FormGrid';
import { resolverOf, useRuleMessages } from '../../settings/forms/rules';
import { useRoles } from '../../settings/forms/useRoles';
import { optionsOf } from '../../shared/labels';
import { OPERATION_KEY } from '../labels';
import type { VaultApplication } from '../queries';
import { SignInFields, useSignInMessages } from '../sign-in';
import ExpiryField from './ExpiryField';
import HomeFields from './HomeFields';
import { ROTATE_DAYS_MAX, accountSchema, type AccountForm } from './account.types';

interface Props {
  initial: AccountForm;
  /** True for a new account: it also asks where it belongs and what signs it in. */
  creating: boolean;
  applications: readonly VaultApplication[];
  busy: boolean;
  onSubmit: (values: AccountForm) => Promise<void>;
  onCancel: () => void;
}

const DAYS_BOX = { htmlInput: { min: 0, max: ROTATE_DAYS_MAX } };

/** An account's description. The password leaves the form with the submit, whatever the answer. */
export default function AccountFormBody({ initial, creating, applications, busy, onSubmit, onCancel }: Readonly<Props>) {
  const { t } = useTranslation();
  const rules = useRuleMessages();
  const signIn = useSignInMessages();
  const { options: roles } = useRoles();
  const schema = useMemo(
    () =>
      accountSchema(
        {
          ...rules,
          ...signIn,
          application: t('simulatorAdmin.vault.applicationRequired'),
          countryCode: t('simulatorAdmin.vault.countryCodeInvalid'),
          date: t('simulatorAdmin.vault.dateInvalid'),
        },
        creating,
      ),
    [creating, rules, signIn, t],
  );
  const { control, handleSubmit, resetField } = useForm<AccountForm, unknown, AccountForm>({ resolver: resolverOf(schema), defaultValues: initial });
  const authType = useWatch({ control, name: 'auth_type' });

  const submit = async (values: AccountForm) => {
    resetField('password');
    await onSubmit(values);
  };

  return (
    <FormGrid onSubmit={handleSubmit(submit)} submitLabel={t('shell.common.save')} busy={busy} onCancel={onCancel}>
      <Cell>
        <RhfTextField control={control} name="label" label={t('simulatorAdmin.vault.label')} hint={t('simulatorAdmin.vault.labelHint')} required />
      </Cell>
      <Cell>
        <RhfTextField control={control} name="role_label" label={t('simulatorAdmin.vault.purpose')} hint={t('simulatorAdmin.vault.purposeHint')} required />
      </Cell>
      {creating && <HomeFields control={control} applications={applications} />}
      {authType === 'PHONE_PASSWORD' && (
        <Cell>
          <RhfTextField
            control={control}
            name="phone_extension"
            label={t('simulatorAdmin.vault.countryCode')}
            hint={creating ? t('simulatorAdmin.vault.countryCodeHint') : t('simulatorAdmin.vault.countryCodeAgain')}
            required
          />
        </Cell>
      )}
      {creating && <SignInFields control={control} authType={authType} identifier="identifier" password="password" />}
      <Cell>
        <RhfSelect control={control} name="expected_roles" label={t('simulatorAdmin.vault.expectedRoles')} hint={t('simulatorAdmin.vault.expectedRolesHint')} options={roles} multiple />
      </Cell>
      <Cell>
        <RhfSelect control={control} name="allowed_operations" label={t('simulatorAdmin.vault.operations')} hint={t('simulatorAdmin.vault.operationsHint')} options={optionsOf(OPERATION_KEY, t)} multiple />
      </Cell>
      <Cell>
        <ExpiryField control={control} />
      </Cell>
      <Cell>
        <RhfTextField control={control} name="rotate_every_days" type="number" label={t('simulatorAdmin.vault.rotateDays')} hint={t('simulatorAdmin.vault.rotateDaysHint')} slotProps={DAYS_BOX} />
      </Cell>
      <Cell wide>
        <RhfSwitch control={control} name="ai_allowed" label={t('simulatorAdmin.vault.aiAllowed')} hint={t('simulatorAdmin.vault.aiAllowedHint')} />
      </Cell>
      <Cell wide>
        <RhfTextField control={control} name="notes" label={t('simulatorAdmin.common.notes')} hint={t('simulatorAdmin.vault.notesHint')} multiline minRows={2} />
      </Cell>
    </FormGrid>
  );
}
