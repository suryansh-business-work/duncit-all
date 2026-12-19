import { useMutation } from '@apollo/client/react';
import { notifySuccess, useConfirm } from '@duncit/dialogs';
import { attempt } from '../attempt';
import { useTranslation } from '../i18n';
import { DELETE_NEARBY_SHORTLIST } from '../nearby/nearbyQueries';

/** Deletes a shortlist once the person agrees. The partners on it are not touched. */
export function useRemoveShortlist(onRemoved: () => Promise<unknown>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const [remove] = useMutation(DELETE_NEARBY_SHORTLIST);
  return async ({ id, name }: { id: string; name: string }) => {
    const sure = await confirm({
      title: t('strategic.shortlist.removeTitle'),
      message: t('strategic.shortlist.removeBody'),
      confirmLabel: t('strategic.shortlist.remove', { vars: { name } }),
      cancelLabel: t('strategic.cancel'),
      destructive: true,
    });
    if (!sure) return;
    await attempt(async () => {
      await remove({ variables: { id } });
      notifySuccess(t('strategic.shortlist.removed'));
      await onRemoved();
    });
  };
}
