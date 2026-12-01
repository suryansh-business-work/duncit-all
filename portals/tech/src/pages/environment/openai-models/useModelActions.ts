import { useCallback, useState } from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';
import { useTranslation } from '@duncit/app-settings';
import { notifyError, notifySuccess, useConfirm } from '@duncit/dialogs';
import type { OpenAiModelKind } from '@duncit/gql-types';
import { logs } from '@duncit/logs';
import { OPENAI_MODEL_OPTIONS, warningText, type ModelView } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import { OPENAI_MODEL_CATALOG, SET_OPENAI_DEFAULT_MODEL, SET_OPENAI_MODEL_EFFORT, SET_OPENAI_MODEL_ENABLED, SYNC_OPENAI_MODELS, type ModelRow } from './queries';

interface Saved {
  id: string;
  done: string;
}

/** Every action reports its own outcome, so a caller never waits on one. */
export interface ModelActions {
  toggle: (model: ModelRow, enabled: boolean) => void;
  setEffort: (model: ModelRow, effort: string) => void;
  setDefault: (kind: OpenAiModelKind, model: ModelView) => void;
  syncNow: () => void;
  syncing: boolean;
  /** What is being saved: a model id, a kind or 'sync'. */
  pending: string | null;
  refresh: () => void;
}

/**
 * The switches, efforts, defaults and live refresh. Anything that raises what
 * OpenAI bills says so first: a model marked high cost, or an effort that bills
 * many reasoning tokens, asks before it is saved.
 */
export function useModelActions(refreshTable: () => void): ModelActions {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const client = useApolloClient();
  const [pending, setPending] = useState<string | null>(null);
  const [saveEnabled] = useMutation(SET_OPENAI_MODEL_ENABLED);
  const [saveEffort] = useMutation(SET_OPENAI_MODEL_EFFORT);
  const [saveDefault] = useMutation(SET_OPENAI_DEFAULT_MODEL);
  const [sync, syncState] = useMutation(SYNC_OPENAI_MODELS);

  const refresh = useCallback(() => {
    refreshTable();
    client.refetchQueries({ include: [OPENAI_MODEL_CATALOG, OPENAI_MODEL_OPTIONS] }).catch((error: unknown) => {
      logs.portal.tech.error('useModelActions', 'refresh', { reason: parseApiError(error) });
    });
  }, [client, refreshTable]);

  const run = useCallback(
    async ({ id, done }: Saved, save: () => Promise<unknown>) => {
      setPending(id);
      try {
        await save();
        notifySuccess(done);
      } catch (error) {
        notifyError(parseApiError(error, t('tech.openAiModels.saveFailed')));
      } finally {
        setPending(null);
        refresh();
      }
    },
    [refresh, t]
  );

  /** Asks when the model is marked high cost. True when it may go on. */
  const acceptCost = useCallback(
    (model: ModelView): Promise<boolean> => {
      const high = model.warnings.find((w) => w.code === 'HIGH_COST');
      if (!high) return Promise.resolve(true);
      return confirm({ title: t('tech.openAiModels.costTitle', { vars: { model: model.id } }), message: warningText(high, model, t), confirmLabel: t('tech.openAiModels.costConfirm'), destructive: true });
    },
    [confirm, t]
  );

  const toggle = useCallback(
    async (model: ModelRow, enabled: boolean) => {
      if (enabled && !(await acceptCost(model))) return;
      if (!enabled && model.pinned_in > 0) {
        const ok = await confirm({ title: t('tech.openAiModels.offTitle', { vars: { model: model.id } }), message: t('tech.openAiModels.offMessage', { vars: { count: model.pinned_in } }), confirmLabel: t('tech.openAiModels.offConfirm'), destructive: true });
        if (!ok) return;
      }
      const done = enabled ? t('tech.openAiModels.switchedOn', { vars: { model: model.id } }) : t('tech.openAiModels.switchedOff', { vars: { model: model.id } });
      await run({ id: model.id, done }, () => saveEnabled({ variables: { model: model.id, enabled } }));
    },
    [acceptCost, confirm, run, saveEnabled, t]
  );

  const setEffort = useCallback(
    async (model: ModelRow, effort: string) => {
      if (effort === 'high' || effort === 'xhigh' || effort === 'max') {
        const ok = await confirm({ title: t('tech.openAiModels.effortTitle', { vars: { model: model.id } }), message: warningText({ code: 'HIGH_EFFORT', date: null, successor: null, days: null }, { ...model, effort }, t), confirmLabel: t('tech.openAiModels.effortConfirm') });
        if (!ok) return;
      }
      await run({ id: model.id, done: t('tech.openAiModels.effortSaved', { vars: { model: model.id } }) }, () => saveEffort({ variables: { model: model.id, effort } }));
    },
    [confirm, run, saveEffort, t]
  );

  const setDefault = useCallback(
    async (kind: OpenAiModelKind, model: ModelView) => {
      if (!(await acceptCost(model))) return;
      await run({ id: kind, done: t('tech.openAiModels.defaultSaved', { vars: { model: model.id } }) }, () => saveDefault({ variables: { kind, model: model.id } }));
    },
    [acceptCost, run, saveDefault, t]
  );

  const syncNow = useCallback(() => run({ id: 'sync', done: t('tech.openAiModels.synced') }, () => sync()), [run, sync, t]);

  return { toggle, setEffort, setDefault, syncNow, syncing: syncState.loading, pending, refresh };
}
