import { useMutation } from '@apollo/client/react';
import { useTranslation } from '@duncit/app-settings';
import { useSimulatorAction } from '../shared/useSimulatorAction';
import { toAccountInput, toMetadataInput, type AccountForm, type AccountHome } from './account';
import { toAccountAccessInput, type AccountAccessForm } from './account-access';
import { CREATE_ACCOUNT, REVOKE_ACCOUNT, ROTATE_ACCOUNT, SET_ACCOUNT_ACCESS, TEST_ACCOUNT, UPDATE_ACCOUNT, type AccountRow } from './queries';
import type { RevokeForm } from './revoke';
import { toRotateInput, type SignInForm } from './sign-in';

const homeOf = (account: AccountRow): AccountHome => ({ key: account.application_key, environment: account.environment });

/**
 * Everything that can be done to an account. Each answers with the account as
 * it is now, or null when the server refused. Nothing that carries a password
 * touches Apollo's cache.
 */
export function useAccountWrites() {
  const { t } = useTranslation();
  const { busy, run } = useSimulatorAction('SimulatorVault');
  const [createMutation] = useMutation(CREATE_ACCOUNT, { fetchPolicy: 'no-cache' });
  const [updateMutation] = useMutation(UPDATE_ACCOUNT);
  const [accessMutation] = useMutation(SET_ACCOUNT_ACCESS);
  const [rotateMutation] = useMutation(ROTATE_ACCOUNT, { fetchPolicy: 'no-cache' });
  const [revokeMutation] = useMutation(REVOKE_ACCOUNT);
  const [testMutation] = useMutation(TEST_ACCOUNT);

  return {
    busy,
    create: (form: AccountForm, home: AccountHome) =>
      run('createAccount', async () => (await createMutation({ variables: { input: toAccountInput(form, home) } })).data?.createSimulatorAccount, t('shell.common.saved')),
    update: (account: AccountRow, form: AccountForm) =>
      run(
        'updateAccount',
        async () => (await updateMutation({ variables: { id: account.id, input: toMetadataInput(form, homeOf(account)) } })).data?.updateSimulatorAccount,
        t('shell.common.saved'),
      ),
    setAccess: (account: AccountRow, form: AccountAccessForm) =>
      run(
        'setAccountAccess',
        async () => (await accessMutation({ variables: { id: account.id, input: toAccountAccessInput(form) } })).data?.setSimulatorAccountAccess,
        t('shell.common.saved'),
      ),
    rotate: (account: AccountRow, form: SignInForm) =>
      run(
        'rotateAccount',
        async () => (await rotateMutation({ variables: { id: account.id, input: toRotateInput(form) } })).data?.rotateSimulatorAccount,
        t('simulatorAdmin.vault.rotatedDone'),
      ),
    revoke: (account: AccountRow, form: RevokeForm) =>
      run('revokeAccount', async () => (await revokeMutation({ variables: { id: account.id, input: form } })).data?.revokeSimulatorAccount, t('simulatorAdmin.vault.revokedDone')),
    test: (account: AccountRow) => run('testAccount', async () => (await testMutation({ variables: { id: account.id } })).data?.testSimulatorAccount),
  };
}

export type AccountWrites = ReturnType<typeof useAccountWrites>;
