import type { DocumentNode } from 'graphql';
import { useMutation } from '@apollo/client/react';
import { notify, useConfirm } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';

/** The copy of one delete: the confirm's title and message, its button, and the toast once it is gone. Each takes `{name}`. */
export interface DeleteCopy {
  title: string;
  message: string;
  confirm: string;
  done: string;
}

/**
 * Delete one named record after a destructive confirm — a Media Library image
 * or a banner. A refused delete says the server's reason; nothing is removed
 * from the screen until the server said it is gone.
 */
export function useConfirmedDelete(mutation: DocumentNode, copy: DeleteCopy, onDeleted: () => void) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const [remove, { loading }] = useMutation(mutation);

  const destroy = async (record: { id: string; name: string }) => {
    const vars = { name: record.name };
    const ok = await confirm({ title: t(copy.title, { vars }), message: t(copy.message, { vars }), confirmLabel: t(copy.confirm), destructive: true });
    if (!ok) return;
    try {
      await remove({ variables: { id: record.id } });
      notify(t(copy.done, { vars }), 'success');
      onDeleted();
    } catch (error) {
      notify(parseApiError(error), 'error');
    }
  };

  return { destroy, deleting: loading };
}
