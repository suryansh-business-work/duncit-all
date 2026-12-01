import { Tooltip } from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import ReplyIcon from '@mui/icons-material/Reply';
import { DuncitIconButton } from '@duncit/buttons';
import { actionsColumn, type DuncitColumn } from '@duncit/table';
import type { Translate } from '@duncit/shell';
import { PLATFORM_LABEL } from '../social-accounts-page/copy';
import type { SocialPlatform } from '../social-accounts-page/queries';
import { REMOVAL_COPY } from './comment-copy';
import type { SocialCommentRemoval } from './comments.queries';
import type { CommentAccount } from './queries';

/** What a row needs for its Reply and Delete: which comment, where, and whether it is already down. */
export interface ActionableComment {
  id: string;
  platform: SocialPlatform;
  account_id: string;
  removed_at: string | null;
}

/** Why this comment cannot be taken down from here; null when it can. */
export function removalBlocked(comment: ActionableComment, account: CommentAccount | undefined, t: Translate): string | null {
  if (comment.removed_at) return t('marketing.comments.alreadyRemoved');
  const permission = account?.comment_removal_missing_permission;
  return permission ? t('marketing.comments.cannotRemove', { vars: { network: t(PLATFORM_LABEL[comment.platform]), permission } }) : null;
}

/** What the comment's network does with it; a delete until the account is known. */
export const removalHow = (account: CommentAccount | undefined): SocialCommentRemoval => account?.comment_removal ?? 'DELETE';

interface Args<T> {
  accounts: readonly CommentAccount[];
  /** Whether this person may take comments down at all. */
  canDelete: boolean;
  /** The row as a comment, or null for one that is not (a DM). */
  commentOf: (row: T) => ActionableComment | null;
  onReply: (row: T) => void;
  onDelete: (comment: ActionableComment, how: SocialCommentRemoval) => void;
}

/** Reply and Delete at the end of a comment's row; a DM's row has neither. */
export function commentActionsColumn<T>({ accounts, canDelete, commentOf, onReply, onDelete }: Args<T>, t: Translate): DuncitColumn<T> {
  const byId = new Map(accounts.map((account) => [account.id, account]));
  return actionsColumn<T>({
    width: 120,
    renderExtra: (row) => {
      const comment = commentOf(row);
      if (!comment) return null;
      const account = byId.get(comment.account_id);
      const how = removalHow(account);
      const blocked = removalBlocked(comment, account, t);
      const label = blocked ?? t(REMOVAL_COPY[how].action);
      return (
        <>
          {!comment.removed_at && (
            <Tooltip title={t('marketing.comments.reply')}>
              <DuncitIconButton size="small" onClick={() => onReply(row)} data-testid={`comment-reply-${comment.id}`}>
                <ReplyIcon fontSize="small" />
              </DuncitIconButton>
            </Tooltip>
          )}
          {canDelete && (
            <Tooltip title={label}>
              {/* span keeps the tooltip working while the button is disabled */}
              <span>
                <DuncitIconButton size="small" color="error" disabled={blocked !== null} onClick={() => onDelete(comment, how)} aria-label={label} data-testid={`comment-delete-${comment.id}`}>
                  <DeleteOutlineIcon fontSize="small" />
                </DuncitIconButton>
              </span>
            </Tooltip>
          )}
        </>
      );
    },
  });
}
