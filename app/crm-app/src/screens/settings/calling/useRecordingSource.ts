import { useCallback, useEffect, useState } from 'react';
import { CrmTelephony } from 'crm-telephony';
import { logs } from '@duncit/logs';

import { DEFAULT_RECORDING_SOURCE, type RecordingSource } from '@/features/calls/recordingSource';
import { readRecordingSource, saveRecordingSource } from '@/services/recording-source';

const SCOPE = 'crm-app/RecordingSource';

/** What the last action said, as a crmApp.recordingSource key. */
export type RecordingSourceNote = 'saved' | 'saveFailed' | 'folderCancelled' | 'folderFailed';

/** Settings › Call recording source: the saved choice, saving a new one, and the folder picker. */
export function useRecordingSource() {
  const [source, setSource] = useState<RecordingSource | null>(null);
  const [note, setNote] = useState<RecordingSourceNote | null>(null);

  useEffect(() => {
    readRecordingSource()
      .then(setSource)
      .catch((error: unknown) => {
        logs.crmApp.warn(SCOPE, 'read', {
          error,
          msg: 'The recording source could not be read; Automatic is shown',
        });
        setSource(DEFAULT_RECORDING_SOURCE);
      });
  }, []);

  const choose = useCallback(async (next: RecordingSource) => {
    try {
      await saveRecordingSource(next);
      setSource(next);
      setNote('saved');
    } catch (error) {
      logs.crmApp.warn(SCOPE, 'save', { error, msg: 'The recording source could not be saved' });
      setNote('saveFailed');
    }
  }, []);

  /** Android's folder picker, opened at `start`; backing out keeps the current choice. */
  const pickFolder = useCallback(
    async (start: string | null) => {
      try {
        const picked = await CrmTelephony?.pickRecordingFolder(start);
        if (!picked) {
          setNote('folderCancelled');
          return;
        }
        await choose({ mode: 'FOLDER', uri: picked.uri, label: picked.label });
      } catch (error) {
        logs.crmApp.warn(SCOPE, 'pick', { error, msg: 'The folder picker could not be opened' });
        setNote('folderFailed');
      }
    },
    [choose],
  );

  return { source, note, choose, pickFolder };
}
