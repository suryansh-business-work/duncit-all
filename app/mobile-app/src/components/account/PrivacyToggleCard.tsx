import { useState } from 'react';
import { AppSwitch } from '@/components/AppSwitch';
import { useTranslation } from '@/hooks/useTranslation';
import { SettingsRow } from './SettingsRow';

import { fireAndForget } from '@/utils/fire-and-forget';

/** Account privacy toggle — a private profile hides posts and status from people
 * who don't follow you (Instagram-style). Name + avatar stay visible. */
export function PrivacyToggleCard({
  isPrivate,
  onChange,
}: Readonly<{ isPrivate: boolean; onChange: (next: boolean) => Promise<void> }>) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);

  const onValueChange = async (next: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      await onChange(next);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsRow
      testID="privacy-card"
      icon="lock"
      title={t('mweb.account.privateProfile')}
      subtitle={t('mweb.account.privateProfileHint')}
      right={
        <AppSwitch
          testID="privacy-switch"
          aria-label={t('mweb.account.togglePrivateAccount')}
          value={isPrivate}
          disabled={busy}
          onValueChange={(next) => fireAndForget(onValueChange(next))}
        />
      }
    />
  );
}
