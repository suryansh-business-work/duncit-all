import { useCallback } from 'react';
import { useMutation } from '@apollo/client/react';
import { notify, useConfirm } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { SERVICE_ACCOUNT } from '../copy';
import { DISCONNECT_GOOGLE_DRIVE, GOOGLE_DRIVE_ACCOUNTS, GOOGLE_DRIVE_STATUS, SET_GOOGLE_DRIVE_DEFAULT, START_GOOGLE_DRIVE_CONNECT, type DriveAccount } from '../queries';

const REFETCH = [{ query: GOOGLE_DRIVE_ACCOUNTS }, { query: GOOGLE_DRIVE_STATUS }];

/**
 * Connecting, choosing and disconnecting the Google accounts Drive is read as.
 * Connecting leaves for Google's consent screen and comes back to the Accounts
 * tab; choosing and disconnecting ask first, because they change what every
 * Drive screen, Reel Studio and the MCP tools can see.
 */
export function useAccountActions() {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const [start, startState] = useMutation<{ startGoogleDriveConnect: string }>(START_GOOGLE_DRIVE_CONNECT);
  const [setDefault, defaultState] = useMutation(SET_GOOGLE_DRIVE_DEFAULT, { refetchQueries: REFETCH, awaitRefetchQueries: true });
  const [disconnect, disconnectState] = useMutation(DISCONNECT_GOOGLE_DRIVE, { refetchQueries: REFETCH, awaitRefetchQueries: true });

  const connect = useCallback(async (loginHint?: string) => {
    try {
      const { data } = await start({ variables: { login_hint: loginHint ?? null } });
      if (data?.startGoogleDriveConnect) globalThis.location.assign(data.startGoogleDriveConnect);
    } catch (error) {
      notify(parseApiError(error), 'error');
    }
  }, [start]);

  const makeDefault = useCallback(async (account: DriveAccount | null) => {
    const vars = { email: account?.email ?? t('marketing.googleDrive.serviceAccount') };
    const ok = await confirm({ title: t('marketing.googleDrive.makeDefaultTitle'), message: t('marketing.googleDrive.makeDefaultMessage', { vars }), confirmLabel: t('marketing.googleDrive.makeDefault') });
    if (!ok) return;
    try {
      await setDefault({ variables: { account: account?.id ?? SERVICE_ACCOUNT } });
      notify(t('marketing.googleDrive.madeDefault', { vars }), 'success');
    } catch (error) {
      notify(parseApiError(error), 'error');
    }
  }, [confirm, setDefault, t]);

  const remove = useCallback(async (account: DriveAccount) => {
    const vars = { email: account.email };
    const ok = await confirm({
      title: t('marketing.googleDrive.disconnectTitle'),
      message: t(account.is_default ? 'marketing.googleDrive.disconnectDefaultMessage' : 'marketing.googleDrive.disconnectMessage', { vars }),
      confirmLabel: t('marketing.googleDrive.disconnect'),
      destructive: true,
    });
    if (!ok) return;
    try {
      await disconnect({ variables: { account_id: account.id } });
      notify(t('marketing.googleDrive.disconnected', { vars }), 'success');
    } catch (error) {
      notify(parseApiError(error), 'error');
    }
  }, [confirm, disconnect, t]);

  return { connect, makeDefault, remove, busy: startState.loading || defaultState.loading || disconnectState.loading };
}
