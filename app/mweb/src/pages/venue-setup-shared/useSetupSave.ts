import { useState } from 'react';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';

/**
 * A setup card's save state: `run` clears the last answer, runs the write and
 * says how it went — the server's own reason when it refuses, else
 * `partners.venueSetup.saveFailed`. The native app's useSetupSave, on mWeb.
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
      setError(parseApiError(e, t('partners.venueSetup.saveFailed')) || t('partners.venueSetup.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  return { saving, saved, error, run };
}
