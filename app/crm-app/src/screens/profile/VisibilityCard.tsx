import { useState } from 'react';
import { fireAndForget, logs } from '@duncit/logs';

import { Card } from '@/components/Card';
import { useTranslation } from '@/hooks/useTranslation';
import { TabAlert } from '@/screens/lead/tabs/TabAlert';
import { haptics } from '@/services/haptics';
import { errorMessage } from '@/utils/errors';
import { SwitchRow } from './SwitchRow';

interface Props {
  isPrivate: boolean;
  onChange: (isPrivate: boolean) => Promise<void>;
}

/**
 * Public or private profile. A private one hides posts and status from people
 * who do not follow the account; the name and photo stay visible.
 */
export function VisibilityCard({ isPrivate, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const change = async (next: boolean) => {
    setError(null);
    setBusy(true);
    try {
      await onChange(next);
    } catch (err) {
      haptics.error();
      setError(errorMessage(err, t('shell.profile.genericError')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title={t('shell.profile.details.privacyTitle')} testID="profile-visibility">
      {error ? (
        <TabAlert tone="danger" testID="profile-visibility-error">
          {error}
        </TabAlert>
      ) : null}
      <SwitchRow
        label={t('shell.profile.details.privateLabel')}
        description={t('shell.profile.details.privateHint')}
        checked={isPrivate}
        locked={false}
        busy={busy}
        onChange={(next) =>
          fireAndForget(change(next), logs.crmApp, 'crm-app/VisibilityCard', 'change')
        }
        testID="profile-private"
      />
    </Card>
  );
}
