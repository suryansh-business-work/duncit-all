import { useState } from 'react';
import { logs } from '@duncit/logs';

import { haptics } from '@/services/haptics';

/**
 * The save state every switch on the Notifications tab shares: which row is
 * busy, whether the last write landed, whether it failed. The failure is a
 * flag, worded by the card; the error itself goes to the log.
 */
export function useSwitchSave(action: string) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  const run = async (key: string, work: () => Promise<unknown>) => {
    setBusyKey(key);
    setSaved(false);
    setSaveFailed(false);
    try {
      await work();
      setSaved(true);
    } catch (error) {
      haptics.error();
      setSaveFailed(true);
      logs.crmApp.error('crm-app/profile', action, { error, key });
    } finally {
      setBusyKey(null);
    }
  };

  return { busyKey, saved, saveFailed, run };
}

export type SwitchSave = ReturnType<typeof useSwitchSave>;
