import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Alert, Dialog, DialogContent, DialogTitle, Stack } from '@mui/material';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import type { AppBuildApp, AppBuildPlatform } from '../../../app-builds/queries';
import { NOTIFY_OUTDATED_APP_USERS } from '../queries';
import NotifyOutdatedForm from './notify-outdated.form';
import type { NotifyOutdatedValues } from './notify-outdated.types';

export interface NotifyTarget {
  app: AppBuildApp;
  appName: string;
  platform: AppBuildPlatform;
  liveVersion: string;
  users: number;
  activeDays: number;
}

interface Props {
  target: NotifyTarget;
  onClose: () => void;
  /** Called once the server has recorded the notice. */
  onSent: () => void;
}

const freshKey = () => globalThis.crypto.randomUUID();

/**
 * One push and inbox message to everyone still on an older version. Mounted per
 * opening, so each carries its own idempotency key: a double click sends once,
 * and the server's 24-hour rule stops a second notice for the same version.
 */
export default function NotifyOutdatedDialog({ target, onClose, onSent }: Readonly<Props>) {
  const { t } = useTranslation();
  const [key, setKey] = useState(freshKey);
  const [send, { loading }] = useMutation(NOTIFY_OUTDATED_APP_USERS);
  const vars = { app: target.appName, version: target.liveVersion };
  const initial = { title: t('techMobile.notifyDefaultTitle', { vars }), body: t('techMobile.notifyDefaultBody', { vars }) };

  const submit = async (values: NotifyOutdatedValues) => {
    try {
      const result = await send({
        variables: { app: target.app, platform: target.platform, input: { ...values, active_days: target.activeDays, idempotency_key: key } },
      });
      const notice = result.data?.notifyOutdatedAppUsers;
      notifySuccess(
        t('techMobile.notifySent', { vars: { users: String(notice?.users ?? target.users), delivered: String(notice?.delivered ?? 0) } })
      );
      onSent();
      onClose();
    } catch (error) {
      // A refused send is recorded as failed; a new key lets the next press try again.
      setKey(freshKey());
      notifyError(parseApiError(error));
    }
  };

  return (
    <Dialog open onClose={loading ? undefined : onClose} maxWidth="sm" fullWidth data-testid="notify-outdated-dialog">
      <DialogTitle>{t('techMobile.notifyTitle')}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Alert severity="info">
            {t('techMobile.notifyWho', { vars: { users: String(target.users), version: target.liveVersion, days: String(target.activeDays) } })}
          </Alert>
          <NotifyOutdatedForm initial={initial} busy={loading} onCancel={onClose} onSubmit={submit} />
        </Stack>
      </DialogContent>
    </Dialog>
  );
}
