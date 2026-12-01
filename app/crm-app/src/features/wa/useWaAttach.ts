import { useState } from 'react';
import { waFileProblem } from '@duncit/utils';
import { fireAndForget, logs } from '@duncit/logs';

import { useTranslation } from '@/hooks/useTranslation';
import { errorMessage } from '@/utils/errors';
import {
  pickAnyFile,
  pickPhotoOrVideo,
  uploadWaFile,
  type PickedWaFile,
  type WaMediaValue,
} from './waMedia';

const SCOPE = 'crm-app/WaAttach';

/** Picking and uploading a message's one file: refused before the upload when WhatsApp would not take it. */
export function useWaAttach(onChange: (value: WaMediaValue) => void) {
  const { t } = useTranslation();
  const [choosing, setChoosing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [percent, setPercent] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);

  const attach = async (pick: () => Promise<PickedWaFile | null>) => {
    try {
      const file = await pick();
      if (!file) return;
      const reason = waFileProblem(file);
      setProblem(reason ? t(reason) : null);
      if (reason) return;
      setPercent(0);
      setUploading(true);
      onChange(await uploadWaFile(file, setPercent));
    } catch (err) {
      logs.crmApp.warn(SCOPE, 'attach', { error: err });
      setProblem(errorMessage(err, t('crmWaGen.media.failed')));
    } finally {
      setUploading(false);
    }
  };
  const start = (pick: () => Promise<PickedWaFile | null>) =>
    fireAndForget(attach(pick), logs.crmApp, SCOPE, 'start');

  return {
    choosing,
    uploading,
    /** How far the upload is, in whole percent. */
    percent,
    problem,
    choose: () => setChoosing(true),
    close: () => setChoosing(false),
    forget: () => setProblem(null),
    photo: () => start(pickPhotoOrVideo),
    file: () => start(pickAnyFile),
  };
}

export type WaAttach = ReturnType<typeof useWaAttach>;
