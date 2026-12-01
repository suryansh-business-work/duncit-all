import { useCallback, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import type { DocumentNode } from 'graphql';
import { useNavigate } from 'react-router';
import { logs } from '@duncit/logs';
import { notifyError, notifySuccess, useConfirm } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { useConflicts } from '../conflicts/useConflicts';
import { siteNames } from '../copy/words';
import { errorCode, VERSION_CONFLICT } from '../errors';
import { useIssues } from '../issues/useIssues';
import { editRecordPath, recordPath } from '../paths';
import { answered, type ExperienceRecord, type ExperienceSystem, type RecordData } from '../system';
import { useVersionConflict } from '../useVersionConflict';
import { DONE_TEXT, questionOf } from './action-copy';
import type { Action, AskedAction, Outcome } from './actions';

export interface Dates {
  starts_at: string;
  ends_at: string | null;
}

interface Args {
  system: ExperienceSystem;
  /** Something changed: read it again. */
  onDone: (outcome: Outcome, record: ExperienceRecord) => void;
  /** Somebody else changed it: read the newest. */
  onReload: () => unknown;
}

export interface Lifecycle {
  busy: boolean;
  /** Ask about an action, do it, say so. */
  run: (action: Action, record: ExperienceRecord) => Promise<void>;
  /** The record whose dates are being asked for. */
  scheduling: ExperienceRecord | null;
  closeSchedule: () => void;
  /** Set its dates and publish it. */
  schedule: (record: ExperienceRecord, dates: Dates) => Promise<void>;
  /** Send one change of a record that has been asked about already. */
  change: (outcome: Outcome, record: ExperienceRecord, mutation: DocumentNode, variables: Record<string, unknown>) => Promise<boolean>;
}

/** The moves that are sent with nothing but the version the person was looking at. */
function moveOf({ documents }: ExperienceSystem, action: AskedAction): DocumentNode | undefined {
  switch (action) {
    case 'PAUSE':
      return documents.pause;
    case 'RESUME':
      return documents.resume;
    case 'ARCHIVE':
      return documents.archive;
    case 'ENABLE':
    case 'DISABLE':
      return documents.enable;
    default:
      return undefined;
  }
}

/** Do one thing to a record: ask, do it, say so. Every change carries the version the person was looking at. */
export function useLifecycle({ system, onDone, onReload }: Readonly<Args>): Lifecycle {
  const { t } = useTranslation();
  const client = useApolloClient();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const withConflicts = useConflicts();
  const versionConflict = useVersionConflict();
  const showIssues = useIssues();
  const [busy, setBusy] = useState(false);
  const [scheduling, setScheduling] = useState<ExperienceRecord | null>(null);

  const mutate = useCallback(
    async (mutation: DocumentNode, variables: Record<string, unknown>): Promise<ExperienceRecord> => {
      const { data } = await client.mutate<RecordData>({ mutation, variables });
      return answered(t, data);
    },
    [client, t],
  );

  const edit = useCallback((record: ExperienceRecord) => navigate(editRecordPath(system.path, record.id)), [navigate, system]);

  /** Says why it did not happen, and what can be done about it. */
  const refused = useCallback(
    async (outcome: Outcome, record: ExperienceRecord, error: unknown): Promise<false> => {
      if (errorCode(error) === VERSION_CONFLICT) {
        await versionConflict(onReload);
      } else if (!(await showIssues(error, () => edit(record)))) {
        logs.portal.marketing.error(system.id, outcome, { error });
        notifyError(parseApiError(error));
      }
      return false;
    },
    [edit, onReload, showIssues, system, versionConflict],
  );

  /** Runs it and says how it went; false when it did not happen. */
  const attempt = useCallback(
    async (outcome: Outcome, record: ExperienceRecord, work: () => Promise<boolean>): Promise<boolean> => {
      setBusy(true);
      const done = await work().catch((error: unknown) => refused(outcome, record, error));
      setBusy(false);
      if (!done) return false;
      notifySuccess(t(DONE_TEXT[outcome], { vars: { name: record.name } }));
      onDone(outcome, record);
      return true;
    },
    [onDone, refused, t],
  );

  const doIt = useCallback(
    async (action: AskedAction, record: ExperienceRecord): Promise<boolean> => {
      const { id, version: expected_version } = record;
      const { documents, path } = system;
      const move = moveOf(system, action);
      if (move) return Boolean(await mutate(move, { id, expected_version, ...(move === documents.enable && { enabled: action === 'ENABLE' }) }));
      if (action === 'PUBLISH') return Boolean(await withConflicts((accept) => mutate(documents.publish, { id, expected_version, accept_conflicts: accept }), () => edit(record)));
      if (action === 'DUPLICATE') {
        const copy = await mutate(documents.duplicate, { id });
        await navigate(recordPath(path, copy.id));
        return true;
      }
      await client.mutate({ mutation: documents.remove, variables: { id } });
      return true;
    },
    [client, edit, mutate, navigate, system, withConflicts],
  );

  const run = useCallback(
    async (action: Action, record: ExperienceRecord): Promise<void> => {
      if (action === 'EDIT') await edit(record);
      else if (action === 'SCHEDULE') setScheduling(record);
      else if (await confirm(questionOf(t, action, record.name, siteNames(t, record.sites)))) await attempt(action, record, () => doIt(action, record));
    },
    [attempt, confirm, doIt, edit, t],
  );

  const schedule = useCallback(
    async (record: ExperienceRecord, dates: Dates): Promise<void> => {
      const variables = { id: record.id, expected_version: record.version, ...dates };
      const send = (accept: boolean) => mutate(system.documents.schedule, { ...variables, accept_conflicts: accept });
      const done = await attempt('SCHEDULE', record, async () => Boolean(await withConflicts(send, () => edit(record))));
      if (done) setScheduling(null);
    },
    [attempt, edit, mutate, system, withConflicts],
  );

  const change = useCallback(
    (outcome: Outcome, record: ExperienceRecord, mutation: DocumentNode, variables: Record<string, unknown>) =>
      attempt(outcome, record, async () => Boolean(await mutate(mutation, { id: record.id, expected_version: record.version, ...variables }))),
    [attempt, mutate],
  );

  const closeSchedule = useCallback(() => setScheduling(null), []);

  return { run, busy, scheduling, closeSchedule, schedule, change };
}
