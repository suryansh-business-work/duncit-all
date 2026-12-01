import { useCallback, useRef, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { useLocation, useNavigate } from 'react-router';
import type { WebsiteExperienceIssue } from '@duncit/gql-types';
import { logs } from '@duncit/logs';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { useConflicts } from '../conflicts/useConflicts';
import { BAD_USER_INPUT, errorCode, issuesOf, VERSION_CONFLICT, type StepKey } from '../errors';
import { editRecordPath, recordPath } from '../paths';
import { answered, type ExperienceRecord, type ExperienceSystem, type RecordData } from '../system';
import { useVersionConflict } from '../useVersionConflict';

interface Args {
  system: ExperienceSystem;
  /** The saved record; null while it was never saved. */
  record: ExperienceRecord | null;
  /** The template it starts from. */
  template: string | null;
  toInput: () => unknown;
  /** What the server refused, put on its fields. */
  showIssues: (issues: readonly WebsiteExperienceIssue[]) => StepKey;
  openStep: (step: StepKey) => void;
  /** It is saved: nothing on the page is only here any more. */
  onSaved: (record: ExperienceRecord) => void;
  /** Somebody else saved: start again from what is there now. */
  onReload: () => unknown;
}

/** Saves the working copy, and puts it on the websites when it is asked to. */
export function useSaveRecord({ system, record, template, toInput, showIssues, openStep, onSaved, onReload }: Readonly<Args>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const navigate = useNavigate();
  const { search } = useLocation();
  const withConflicts = useConflicts();
  const versionConflict = useVersionConflict();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The same key for as long as the page is open: a save sent twice makes one draft.
  const clientKey = useRef(crypto.randomUUID());

  const refuse = useCallback(
    async (failure: unknown) => {
      const issues = issuesOf(failure);
      if (errorCode(failure) === VERSION_CONFLICT) {
        await versionConflict(onReload, true);
        return;
      }
      if (errorCode(failure) === BAD_USER_INPUT && issues.length > 0) {
        openStep(showIssues(issues));
        setError(t('marketing.websiteExperience.issue.count', { count: issues.length, vars: { n: String(issues.length) } }));
        return;
      }
      logs.portal.marketing.error(system.id, 'save', { error: failure });
      setError(parseApiError(failure));
      notifyError(parseApiError(failure));
    },
    [onReload, openStep, showIssues, system, t, versionConflict],
  );

  const save = useCallback(async (): Promise<ExperienceRecord> => {
    const input = toInput();
    const { documents } = system;
    const request = record
      ? { mutation: documents.update, variables: { id: record.id, expected_version: record.version, input } }
      : { mutation: documents.create, variables: { input, template, client_key: clientKey.current } };
    const { data } = await client.mutate<RecordData>(request);
    const saved = answered(t, data);
    onSaved(saved);
    return saved;
  }, [client, onSaved, record, system, t, template, toInput]);

  const guarded = useCallback(
    async (work: () => Promise<void>) => {
      setBusy(true);
      setError(null);
      try {
        await work();
      } catch (error_) {
        await refuse(error_);
      } finally {
        setBusy(false);
      }
    },
    [refuse],
  );

  const saveDraft = useCallback(
    () =>
      guarded(async () => {
        const saved = await save();
        notifySuccess(t('marketing.websiteExperience.done.save', { vars: { name: saved.name } }));
        // A new record gets its own address, so a reload opens it and nothing is made twice.
        if (!record) await navigate({ pathname: editRecordPath(system.path, saved.id), search }, { replace: true });
      }),
    [guarded, navigate, record, save, search, system, t],
  );

  const publish = useCallback(
    () =>
      guarded(async () => {
        const saved = await save();
        const send = async (accept: boolean) => {
          const { data } = await client.mutate<RecordData>({ mutation: system.documents.publish, variables: { id: saved.id, expected_version: saved.version, accept_conflicts: accept } });
          return answered(t, data);
        };
        const live = await withConflicts(send, () => openStep('schedule'));
        // Not published after all: the work is saved, and stays open.
        if (!live && !record) await navigate(editRecordPath(system.path, saved.id), { replace: true });
        if (!live) return;
        notifySuccess(t('marketing.websiteExperience.done.publish', { vars: { name: live.name } }));
        await navigate(recordPath(system.path, live.id));
      }),
    [client, guarded, navigate, openStep, record, save, system, t, withConflicts],
  );

  return { busy, error, saveDraft, publish };
}
