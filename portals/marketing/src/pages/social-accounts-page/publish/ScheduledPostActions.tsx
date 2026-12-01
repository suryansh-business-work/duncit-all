import { Link as RouterLink } from 'react-router';
import { Stack } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import EventRepeatIcon from '@mui/icons-material/EventRepeat';
import ReplayIcon from '@mui/icons-material/Replay';
import RuleIcon from '@mui/icons-material/Rule';
import SendIcon from '@mui/icons-material/Send';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import type { SocialScheduledPost } from '../publish.queries';
import { isBusy, isMovable, isOut, plannerPostOf, usePlanner } from '../planner/planner';
import { usePublishActions } from './usePublishActions';
import { canDeletePost, canEditPost } from './post-status';

const RETRYABLE = new Set(['FAILED', 'PARTIAL']);

interface Props {
  post: SocialScheduledPost;
  onEdit: (post: SocialScheduledPost) => void;
  /** Called after the post is deleted, so a dialog around the card can close. */
  onRemoved?: () => void;
  /** In a row above the post, rather than a column beside its card. */
  inline?: boolean;
}

/** What can be done with a post in its current state, as a column of buttons beside its card. */
export default function ScheduledPostActions({ post, onEdit, onRemoved, inline = false }: Readonly<Props>) {
  const { t } = useTranslation();
  const actions = usePublishActions();
  const planner = usePlanner();
  const placed = plannerPostOf(post);

  const remove = async () => {
    // One that is out may be taken down from its networks too, and that is asked in the planner's own dialog.
    if (planner && isOut(placed)) {
      onRemoved?.();
      planner.remove([placed]);
      return;
    }
    if (await actions.remove(post)) onRemoved?.();
  };

  return (
    <Stack direction={inline ? 'row' : { xs: 'row', sm: 'column' }} spacing={1} useFlexGap sx={{ flexShrink: 0, flexWrap: 'wrap', alignItems: 'stretch' }}>
      {post.status === 'PENDING_APPROVAL' && (
        <DuncitButton size="small" variant="outlined" startIcon={<RuleIcon />} component={RouterLink} to="/approvals" data-testid="social-open-approvals">
          {t('marketing.social.openApprovals')}
        </DuncitButton>
      )}
      {canEditPost(post.status) && (
        <DuncitButton size="small" variant="outlined" startIcon={<EditOutlinedIcon />} onClick={() => onEdit(post)}>
          {t('shell.common.edit')}
        </DuncitButton>
      )}
      {post.status === 'SCHEDULED' && (
        <DuncitButton size="small" variant="outlined" startIcon={<SendIcon />} onClick={() => actions.shareNow(post)}>
          {t('marketing.social.shareNow')}
        </DuncitButton>
      )}
      {RETRYABLE.has(post.status) && (
        <DuncitButton size="small" variant="outlined" startIcon={<ReplayIcon />} onClick={() => actions.retry(post)}>
          {t('marketing.social.retryFailed')}
        </DuncitButton>
      )}
      {planner && !isBusy(placed) && (
        <>
          <DuncitButton size="small" variant="outlined" startIcon={<ContentCopyIcon />} onClick={() => planner.duplicate(placed)}>
            {t('marketing.planner.duplicate')}
          </DuncitButton>
          {isMovable(placed) && (
            <DuncitButton size="small" variant="outlined" startIcon={<EventRepeatIcon />} onClick={() => planner.reschedule([placed])}>
              {t('marketing.planner.reschedule')}
            </DuncitButton>
          )}
          <DuncitButton size="small" variant="outlined" startIcon={<AutoAwesomeIcon />} onClick={() => planner.showQuality(placed)}>
            {t('marketing.planner.quality')}
          </DuncitButton>
        </>
      )}
      {canDeletePost(post.status) && (
        <DuncitButton size="small" color="error" startIcon={<DeleteOutlineIcon />} onClick={remove}>
          {t('shell.common.delete')}
        </DuncitButton>
      )}
    </Stack>
  );
}
