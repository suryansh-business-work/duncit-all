import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from '@duncit/app-settings';
import FormGrid from '../../settings/forms/FormGrid';
import { resolverOf } from '../../settings/forms/rules';
import SignInFields, { useSignInMessages } from './SignInFields';
import { BLANK_SIGN_IN, signInSchema, type SignInForm } from './sign-in.types';

interface Props {
  authType: string;
  busy: boolean;
  onSubmit: (values: SignInForm) => Promise<void>;
  onCancel: () => void;
}

/** New sign-in details for one account. The password leaves the form with the submit, whatever the answer. */
export default function SignInFormBody({ authType, busy, onSubmit, onCancel }: Readonly<Props>) {
  const { t } = useTranslation();
  const messages = useSignInMessages();
  const schema = useMemo(() => signInSchema(authType, messages), [authType, messages]);
  const { control, handleSubmit, resetField } = useForm<SignInForm, unknown, SignInForm>({ resolver: resolverOf(schema), defaultValues: BLANK_SIGN_IN });

  const submit = async (values: SignInForm) => {
    resetField('password');
    await onSubmit(values);
  };

  return (
    <FormGrid onSubmit={handleSubmit(submit)} submitLabel={t('simulatorAdmin.vault.rotate')} busy={busy} onCancel={onCancel}>
      <SignInFields control={control} authType={authType} identifier="identifier" password="password" />
    </FormGrid>
  );
}
