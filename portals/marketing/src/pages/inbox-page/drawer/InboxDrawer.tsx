import { useState } from 'react';
import { Divider } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { useUserData } from '@duncit/user-context';
import LeadOwnerDialog from '../../leads-shared/LeadOwnerDialog';
import { canPickOwner } from '../../leads-shared/roles';
import { PLATFORM_LABEL } from '../../social-accounts-page/copy';
import { FALLBACK_REPLY_MAX } from '../copy';
import type { CommentAccount, InboxComment, SocialReplyCapability } from '../queries';
import { InboxReplyForm } from '../reply-form';
import { canDeleteComments } from '../roles';
import CommentAutomation, { RemovedNote } from './CommentAutomation';
import DeleteCommentButton from './DeleteCommentButton';
import InboxCommentDetails from './InboxCommentDetails';
import InboxDrawerShell from './InboxDrawerShell';
import InboxReplies from './InboxReplies';
import InboxWorkBar from './InboxWorkBar';
import { useInboxActions } from './useInboxActions';

interface Props {
  /** The comment to show; null when closed. */
  comment: InboxComment | null;
  capabilities: readonly SocialReplyCapability[];
  /** The connected accounts, each with what it may do with a comment. */
  accounts: readonly CommentAccount[];
  onClose: () => void;
  /** The server's copy after an action — the queue and the cards behind the drawer should read again too. */
  onChanged: (comment: InboxComment) => void;
}

/** One comment, opened: what was said, what came of it, who has it, what was answered, and the box to answer it. One taken down is only read. */
export default function InboxDrawer({ comment, capabilities, accounts, onClose, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const { user } = useUserData();
  const [picking, setPicking] = useState(false);
  const actions = useInboxActions(comment, onChanged);
  const capability = capabilities.find((item) => item.platform === comment?.platform);
  const account = accounts.find((item) => item.id === comment?.account_id);
  const network = comment ? t(PLATFORM_LABEL[comment.platform]) : '';
  const missing = account?.comment_reply_missing_permission ?? null;
  let blockedReason: string | null = null;
  if (missing) blockedReason = t('marketing.comments.cannotReplyAccount', { vars: { network, permission: missing } });
  else if (capability && !capability.can_reply) blockedReason = t('marketing.inbox.cannotReply', { vars: { network, permission: capability.missing_permission ?? '' } });
  const up = comment !== null && !comment.removed_at;

  return (
    <InboxDrawerShell open={!!comment} onClose={onClose} title={comment?.author_name || comment?.author_handle || t('marketing.inbox.detailsTitle')} testId="inbox-drawer">
      {comment && (
        <>
          <InboxCommentDetails comment={comment} />
          <CommentAutomation comment={comment} />
          <RemovedNote comment={comment} />
          {up && (
            <InboxWorkBar
              item={comment}
              userId={user?.user_id ?? null}
              canPick={canPickOwner(user?.roles)}
              busy={actions.busy}
              onAssign={actions.assign}
              onPick={() => setPicking(true)}
              onStatus={actions.setStatus}
            >
              {canDeleteComments(user?.roles) && <DeleteCommentButton comment={comment} account={account} busy={actions.busy} onDelete={actions.remove} />}
            </InboxWorkBar>
          )}
          <Divider />
          <InboxReplies replies={comment.replies} />
          {up && (
            <InboxReplyForm
              key={comment.id}
              max={capability?.max_length ?? FALLBACK_REPLY_MAX}
              blockedReason={blockedReason}
              busy={actions.busy}
              suggesting={actions.suggesting}
              onSuggest={actions.suggest}
              onSend={actions.reply}
            />
          )}
          {picking && (
            <LeadOwnerDialog
              ownerUserId={comment.assigned_user_id}
              title={t('marketing.inbox.assignTitle')}
              busy={actions.busy}
              onClose={() => setPicking(false)}
              onSave={actions.assign}
            />
          )}
        </>
      )}
    </InboxDrawerShell>
  );
}
