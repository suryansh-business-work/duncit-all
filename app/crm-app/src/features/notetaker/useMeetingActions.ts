import { useState } from 'react';
import { notetakerExportFileOf } from '@duncit/utils';

import {
  CrmAppNotetakerCancelDocument,
  CrmAppNotetakerDeleteDocument,
  CrmAppNotetakerExportDocument,
  CrmAppNotetakerJoinNowDocument,
  CrmAppNotetakerRegenerateDocument,
  CrmAppNotetakerRetryDocument,
  CrmAppNotetakerReviewDocument,
  CrmAppNotetakerStopDocument,
} from '@/graphql/notetaker';
import { shareTextFile } from '@/services/files';
import { gqlRequest } from '@/services/graphql.client';
import { haptics } from '@/services/haptics';
import { errorMessage } from '@/utils/errors';

/** What the detail screen can do with a meeting. */
export type MeetingAction =
  'joinNow' | 'stop' | 'cancel' | 'retry' | 'regenerate' | 'export' | 'review' | 'delete';

/** The file an export is shared as: named by the meeting, never by its title (which may hold anything). */
export const exportFileName = (id: string) => notetakerExportFileOf(id, 'MARKDOWN').filename;

type Outcome = 'done' | 'deleted' | 'unshared';

/** The actions that only change the meeting's state. */
async function mutate(action: 'joinNow' | 'stop' | 'cancel' | 'retry' | 'regenerate', id: string) {
  switch (action) {
    case 'joinNow':
      return gqlRequest(CrmAppNotetakerJoinNowDocument, { id });
    case 'stop':
      return gqlRequest(CrmAppNotetakerStopDocument, { id });
    case 'cancel':
      return gqlRequest(CrmAppNotetakerCancelDocument, { id });
    case 'retry':
      return gqlRequest(CrmAppNotetakerRetryDocument, { id });
    case 'regenerate':
      return gqlRequest(CrmAppNotetakerRegenerateDocument, { id });
  }
}

/** Run one action on a meeting and say what became of it. */
async function run(action: MeetingAction, id: string, saveToCrm: boolean): Promise<Outcome> {
  if (action === 'review') {
    await gqlRequest(CrmAppNotetakerReviewDocument, { id, save_to_crm: saveToCrm });
    return 'done';
  }
  if (action === 'delete') {
    await gqlRequest(CrmAppNotetakerDeleteDocument, { id });
    return 'deleted';
  }
  if (action === 'export') {
    const { notetakerExport } = await gqlRequest(CrmAppNotetakerExportDocument, {
      id,
      format: 'MARKDOWN',
    });
    const shared = await shareTextFile(notetakerExport, exportFileName(id), 'text/markdown');
    return shared ? 'done' : 'unshared';
  }
  await mutate(action, id);
  return 'done';
}

interface Options {
  id: string;
  /** Reviewing saves the notes to the linked lead's activity too. */
  saveToCrm: boolean;
  /** The meeting changed: read it again. */
  onChanged: () => void;
  /** The meeting is gone. */
  onDeleted: () => void;
  fallbackError: string;
  /** Said when the phone has no share sheet for the export. */
  cannotShare: string;
}

/** The detail screen's actions: one runs at a time; its outcome or failure is worded for the person. */
export function useMeetingActions(options: Readonly<Options>) {
  const [busy, setBusy] = useState<MeetingAction | null>(null);
  const [done, setDone] = useState<MeetingAction | null>(null);
  const [error, setError] = useState<string | null>(null);

  const perform = async (action: MeetingAction): Promise<boolean> => {
    setBusy(action);
    setDone(null);
    setError(null);
    try {
      const outcome = await run(action, options.id, options.saveToCrm);
      if (outcome === 'unshared') {
        setError(options.cannotShare);
        return false;
      }
      haptics.success();
      if (outcome === 'deleted') {
        options.onDeleted();
        return true;
      }
      setDone(action);
      if (action !== 'export') options.onChanged();
      return true;
    } catch (err) {
      haptics.error();
      setError(errorMessage(err, options.fallbackError));
      return false;
    } finally {
      setBusy(null);
    }
  };

  return { busy, done, error, perform };
}
