import { useState } from 'react';

import { useTranslation } from '@/hooks/useTranslation';
import { toErrorMessage } from '@/utils/errors';

/**
 * A setup card's save state: `run` clears the last answer, runs the write and
 * says how it went — the server's own reason when it refuses, else
 * `partners.venueSetup.saveFailed`.
 */
export function useSetupSave() {
  const { t } = useTranslation();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (write: () => Promise<void>) => {
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      await write();
      setSaved(true);
    } catch (e) {
      setError(toErrorMessage(e, t('partners.venueSetup.saveFailed')));
    } finally {
      setSaving(false);
    }
  };

  return { saving, saved, error, run };
}
