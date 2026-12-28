import { useState } from 'react';
import { IDLE_SAVE_STATE, trackSave, type SaveState } from '@duncit/utils';

import { useTranslation } from '@/hooks/useTranslation';
import { toErrorMessage } from '@/utils/errors';

/**
 * A setup card's save state: `run` clears the last answer, runs the write and
 * says how it went — the server's own reason when it refuses, else
 * `partners.venueSetup.saveFailed`. `clear` forgets that answer before a new form opens.
 */
export function useSetupSave() {
  const { t } = useTranslation();
  const [state, setState] = useState<SaveState>(IDLE_SAVE_STATE);
  const run = (write: () => Promise<void>) =>
    trackSave(write, setState, (e) => toErrorMessage(e, t('partners.venueSetup.saveFailed')));
  return { ...state, run, clear: () => setState(IDLE_SAVE_STATE) };
}
