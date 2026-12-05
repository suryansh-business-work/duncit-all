import { useCallback, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { notifyError, notifySuccess, useConfirm } from '@duncit/dialogs';
import { useTranslation } from '../i18n';
import { parseApiError } from '@duncit/utils';
import { DELETE_FLOW, DUPLICATE_FLOW, SAVE_FLOW } from '../queries';
import { NODE_KINDS } from '../node-kinds';
import type { AutomationChannel, AutomationFlow, AutomationFlowRow, WhatsappBotProvider } from '../types';
import type { AutomationFlowFormValues } from '../forms/automation-flow';

interface Params {
  channel: AutomationChannel;
  provider?: WhatsappBotProvider;
  /** The list's own path — a flow opens at basePath/<flow id>. */
  basePath: string;
  refetch: () => void;
}

/**
 * Create, duplicate and delete from the list. A new flow is saved with its
 * trigger already on the canvas, so the builder never opens on an empty page.
 * A bot is created on its provider for good: the server never moves it.
 */
export function useFlowActions({ channel, provider, basePath, refetch }: Params) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const [createOpen, setCreateOpen] = useState(false);
  const [save, { loading: creating }] = useMutation<{ saveAutomationFlow: AutomationFlow }>(SAVE_FLOW);
  const [duplicate] = useMutation<{ duplicateAutomationFlow: AutomationFlowRow }>(DUPLICATE_FLOW);
  const [remove] = useMutation<{ deleteAutomationFlow: boolean }>(DELETE_FLOW);

  const open = useCallback(
    (flow: Pick<AutomationFlowRow, 'id'>) => navigate(`${basePath}/${flow.id}`),
    [navigate, basePath]
  );

  const create = useCallback(
    async (values: AutomationFlowFormValues) => {
      try {
        const result = await save({
          variables: {
            input: {
              name: values.name,
              description: values.description,
              channel,
              ...(provider ? { provider } : {}),
              nodes: [
                { id: 'trigger', kind: 'trigger', x: 80, y: 80, data: JSON.stringify(NODE_KINDS.trigger.defaults(channel)) },
              ],
              edges: [],
            },
          },
        });
        const created = result.data?.saveAutomationFlow;
        notifySuccess(t('ai.automation.form.created'));
        setCreateOpen(false);
        if (created) open(created);
      } catch (error) {
        notifyError(parseApiError(error, t('ai.automation.builder.saveFailed')));
      }
    },
    [save, channel, provider, t, open]
  );

  const copy = useCallback(
    async (flow: AutomationFlowRow) => {
      try {
        await duplicate({ variables: { id: flow.id } });
        notifySuccess(t('ai.automation.list.duplicated'));
        refetch();
      } catch (error) {
        notifyError(parseApiError(error, t('ai.automation.builder.saveFailed')));
      }
    },
    [duplicate, refetch, t]
  );

  const destroy = useCallback(
    async (flow: AutomationFlowRow) => {
      const ok = await confirm({
        title: t('ai.automation.list.deleteTitle'),
        message: t('ai.automation.list.deleteMessage', { vars: { name: flow.name } }),
        confirmLabel: t('shell.common.delete'),
        destructive: true,
      });
      if (!ok) return;
      try {
        await remove({ variables: { id: flow.id } });
        notifySuccess(t('ai.automation.list.deleted'));
        refetch();
      } catch (error) {
        notifyError(parseApiError(error, t('ai.automation.builder.saveFailed')));
      }
    },
    [confirm, remove, refetch, t]
  );

  return { createOpen, setCreateOpen, creating, create, open, copy, destroy };
}
