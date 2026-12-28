import { useState } from 'react';
import { useTranslation } from '@duncit/app-settings';
import { IDLE_SAVE_STATE, parseApiError, trackSave, type SaveState } from '@duncit/utils';

/** One write at a time: whether it is running, that it saved, or the server's own reason when it refused. */
export function useSaveState() {
  const { t } = useTranslation();
  const [state, setState] = useState<SaveState>(IDLE_SAVE_STATE);
  const fallback = t('partners.venueSetup.saveFailed');
  const run = (write: () => Promise<void>) => trackSave(write, setState, (error) => parseApiError(error, fallback) || fallback);
  return { ...state, run, clear: () => setState(IDLE_SAVE_STATE) };
}
