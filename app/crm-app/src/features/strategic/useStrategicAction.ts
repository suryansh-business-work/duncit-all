import { useCallback, useState } from 'react';

import { useTranslation } from '@/hooks/useTranslation';
import { errorMessage } from '@/utils/errors';

export interface StrategicNotice {
  message: string;
  tone: 'success' | 'warning' | 'danger';
}

/**
 * Runs one action at a time and keeps what came of it, for the section that
 * asked: the portal's toast, beside the button on a phone. `act` never throws
 * and is true when the action went through.
 */
export function useStrategicAction() {
  const { t } = useTranslation();
  const [notice, setNotice] = useState<StrategicNotice | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const failed = t('strategic.saveFailed');

  const act = useCallback(
    async (key: string, work: () => Promise<StrategicNotice | null>): Promise<boolean> => {
      setBusy(key);
      setNotice(null);
      try {
        setNotice(await work());
        return true;
      } catch (error) {
        setNotice({ message: errorMessage(error, failed), tone: 'danger' });
        return false;
      } finally {
        setBusy(null);
      }
    },
    [failed],
  );

  return { act, busy, notice, say: setNotice, dismiss: () => setNotice(null) };
}

export type StrategicAction = ReturnType<typeof useStrategicAction>;
