import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { accountName } from '../../../accounts';
import type { LaunchAccount } from '../../../queries';
import { BLANK_SIGN_IN, signInSchema, type SignInValues } from './sign-in.types';

interface Props {
  accounts: readonly LaunchAccount[];
  busy: boolean;
  onSubmit: (values: SignInValues) => Promise<void>;
}

/** Another saved account for the session that is open. */
export default function SignInFormBody({ accounts, busy, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(() => signInSchema({ accountRequired: t('simulator.launch.error.account') }), [t]);
  const { control, handleSubmit } = useForm<SignInValues>({ resolver: zodResolver(schema), defaultValues: BLANK_SIGN_IN });
  return (
    <Stack component="form" noValidate spacing={0.5} onSubmit={handleSubmit(onSubmit)} aria-label={t('simulator.signIn.formLabel')}>
      <RhfSelect
        control={control}
        name="account_id"
        size="small"
        label={t('simulator.signIn.otherAccount')}
        options={accounts.map((account) => ({ value: account.id, label: accountName(account) }))}
      />
      <DuncitButton type="submit" variant="outlined" loading={busy} sx={{ alignSelf: 'flex-start' }}>
        {t('simulator.signIn.use')}
      </DuncitButton>
    </Stack>
  );
}
