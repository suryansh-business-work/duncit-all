import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import { DuncitButton } from '@duncit/buttons';
import { HelpTip } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { REMOVAL_COPY } from '../comment-copy';
import { removalBlocked, removalHow } from '../commentActions';
import type { CommentAccount, InboxComment } from '../queries';
import type { DeleteTarget } from '../useDeleteComment';

interface Props {
  comment: InboxComment;
  /** The comment's account; undefined while the accounts are loading. */
  account: CommentAccount | undefined;
  busy: boolean;
  onDelete: (target: DeleteTarget) => Promise<boolean>;
}

/** Take the open comment down, worded by what its network does; a missing permission says so instead. */
export default function DeleteCommentButton({ comment, account, busy, onDelete }: Readonly<Props>) {
  const { t } = useTranslation();
  const how = removalHow(account);
  const blocked = removalBlocked(comment, account, t);
  return (
    <>
      <DuncitButton
        size="small"
        variant="outlined"
        color="error"
        startIcon={<DeleteOutlineIcon />}
        onClick={() => onDelete({ id: comment.id, platform: comment.platform, how })}
        disabled={busy || blocked !== null}
        data-testid="inbox-delete"
      >
        {t(REMOVAL_COPY[how].action)}
      </DuncitButton>
      {blocked && <HelpTip title={blocked} />}
    </>
  );
}
