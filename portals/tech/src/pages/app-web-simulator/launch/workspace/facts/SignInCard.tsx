import { useMutation } from '@apollo/client/react';
import { Alert, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { useSimulatorAction } from '../../../shared/useSimulatorAction';
import { useLaunchAccounts } from '../../accounts';
import { CONFIRM_SIMULATOR_SIGN_IN, SIGN_IN_SIMULATOR, type WorkspaceSession } from '../queries';
import { SignInForm, type SignInValues } from './sign-in';

/** Signing in: finishing what only a person can finish, or using another saved account. */
export default function SignInCard({ session }: Readonly<{ session: WorkspaceSession }>) {
  const { t } = useTranslation();
  const [confirm] = useMutation(CONFIRM_SIMULATOR_SIGN_IN);
  const [signIn] = useMutation(SIGN_IN_SIMULATOR);
  const { busy, run } = useSimulatorAction('SimulatorSignIn');
  const { accounts } = useLaunchAccounts(session);
  const waiting = session.status === 'AUTHENTICATION_REQUIRED';

  // The server answers a refused sign-in as an outcome, not as an error.
  const say = (after: WorkspaceSession | undefined) => {
    if (!after) return;
    if (after.auth_status === 'AUTHENTICATED') notifySuccess(t('simulator.signIn.done'));
    else notifyError(t('simulator.signIn.notYet', { vars: { code: after.auth_code } }));
  };

  const finish = async () => {
    const result = await run('confirmSignIn', () => confirm({ variables: { session_id: session.id } }));
    say(result?.data?.confirmSimulatorAuthentication);
  };
  const signInWith = async ({ account_id }: SignInValues) => {
    const result = await run('signIn', () => signIn({ variables: { session_id: session.id, account_id } }));
    say(result?.data?.authenticateSimulatorSession);
  };

  return (
    <SectionCard title={t('simulator.signIn.title')}>
      <Stack spacing={1.5}>
        {waiting && (
          <Alert
            severity="warning"
            action={
              <DuncitButton color="inherit" size="small" loading={busy} onClick={finish}>
                {t('simulator.signIn.finish')}
              </DuncitButton>
            }
          >
            {t('simulator.signIn.finishBody')}
          </Alert>
        )}
        {session.auth_status === 'FAILED' && <Alert severity="error">{t('simulator.signIn.failed', { vars: { code: session.auth_code } })}</Alert>}
        {accounts.length > 0 ? (
          <SignInForm accounts={accounts} busy={busy} onSubmit={signInWith} />
        ) : (
          <Alert severity="info">{t('simulator.signIn.noAccounts')}</Alert>
        )}
      </Stack>
    </SectionCard>
  );
}
