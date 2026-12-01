import { useCallback } from 'react';
import type { DocumentNode } from 'graphql';
import { useMutation } from '@apollo/client/react';
import { notifyError, useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';

/** Asks first, deletes the row, then tells the page to reload. A refusal is said to the person. */
export function useDeleteRow(mutation: DocumentNode, question: string, onDeleted: () => void) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const [remove] = useMutation(mutation);

  return useCallback(
    async (row: { id: string; title: string }) => {
      const ok = await confirm({ title: question, message: row.title, destructive: true, confirmLabel: t('ai.askDuncit.delete') });
      if (!ok) return;
      try {
        await remove({ variables: { id: row.id } });
        onDeleted();
      } catch (error) {
        notifyError(parseApiError(error) || t('ai.askDuncit.saveFailed'));
      }
    },
    [confirm, remove, question, onDeleted, t]
  );
}
