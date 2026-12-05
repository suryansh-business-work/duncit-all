import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { createLogger, fireAndForget } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { UNLOCK_LIVE_DASHBOARD } from '../documents';
import { refusalOf, savePass } from './linkPass';
import SharedNotice from './SharedNotice';
import { LiveUnlockForm, type LiveLinkUnlockValues } from './live-unlock';

const LOGGER = createLogger('portal');

/** Trade a PASSWORD link's password for a pass, kept in this browser until it expires. */
export default function UnlockPanel({ token, onUnlocked }: Readonly<{ token: string; onUnlocked: (pass: string) => void }>) {
  const { t } = useTranslation();
  const [unlock, { loading }] = useMutation(UNLOCK_LIVE_DASHBOARD, {
    onCompleted: ({ unlockLiveDashboard: granted }) => {
      savePass(token, granted.pass, granted.expires_at);
      onUnlocked(granted.pass);
    },
  });
  const [apiError, setApiError] = useState<string | null>(null);

  const submit = async ({ password }: LiveLinkUnlockValues) => {
    setApiError(null);
    try {
      await unlock({ variables: { token, password } });
    } catch (error) {
      const code = refusalOf(error);
      if (code !== 'BAD_USER_INPUT' && code !== 'TOO_MANY_ATTEMPTS') LOGGER.warn('live-users', 'unlock', { error });
      setApiError(t(code === 'TOO_MANY_ATTEMPTS' ? 'admin.liveUsers.unlock.tooMany' : 'admin.liveUsers.unlock.wrong'));
    }
  };

  return (
    <SharedNotice id="unlock" title={t('admin.liveUsers.unlock.title')} body={t('admin.liveUsers.unlock.body')}>
      <LiveUnlockForm busy={loading} apiError={apiError} onSubmit={(values) => fireAndForget(submit(values), LOGGER, 'live-users', 'unlock')} />
    </SharedNotice>
  );
}
