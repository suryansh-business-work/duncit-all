import { useState } from 'react';
import { IDLE_SAVE_STATE, parseApiError, trackSave, type SaveState } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';

/**
 * A setup card's save state: `run` clears the last answer, runs the write and
 * says how it went — the server's own reason when it refuses, else
 * `partners.venueSetup.saveFailed`. The native app's useSetupSave, on mWeb.
 */
export function useSetupSave() {
  const { t } = useTranslation();
  const [state, setState] = useState<SaveState>(IDLE_SAVE_STATE);
  const fallback = t('partners.venueSetup.saveFailed');
  const run = (write: () => Promise<void>) => trackSave(write, setState, (e) => parseApiError(e, fallback) || fallback);
  return { ...state, run };
}
