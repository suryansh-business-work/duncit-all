import { useCallback } from 'react';
import { useMutation } from '@apollo/client/react';
import { useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/app-settings';
import { PLATFORM_LABEL } from '../social-accounts-page/copy';
import type { SocialPlatform } from '../social-accounts-page/queries';
import { REMOVAL_COPY } from './comment-copy';
import { DELETE_SOCIAL_COMMENT, type RemovedComment, type SocialCommentRemoval } from './comments.queries';
import { runInboxAction } from './drawer/inboxActions';

/** A comment about to be taken down, and what its network will do. */
export interface DeleteTarget {
  id: string;
  platform: SocialPlatform;
  how: SocialCommentRemoval;
}

/** Ask, then take the comment down on its network; resolves true when it is down. */
export function useDeleteComment(onDeleted: (removed: RemovedComment) => void) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const [deleteMut, { loading }] = useMutation<{ deleteSocialComment: RemovedComment }>(DELETE_SOCIAL_COMMENT);

  const remove = useCallback(
    async ({ id, platform, how }: DeleteTarget): Promise<boolean> => {
      const copy = REMOVAL_COPY[how];
      const agreed = await confirm({
        title: t(copy.title),
        message: t(copy.body, { vars: { network: t(PLATFORM_LABEL[platform]) } }),
        confirmLabel: t(copy.action),
        destructive: true,
      });
      if (!agreed) return false;
      return runInboxAction(async () => (await deleteMut({ variables: { id } })).data?.deleteSocialComment, t(copy.done), onDeleted);
    },
    [confirm, deleteMut, onDeleted, t]
  );

  return { remove, deleting: loading };
}
