import { Stack } from '@mui/material';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import EditIcon from '@mui/icons-material/Edit';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import type { SocialChannel } from '../../channels';
import PostSummary from './PostSummary';
import type { CampaignPostValues } from './post-values';
import { moveButtonId, type Way } from './usePostList';

interface Props {
  channel: SocialChannel;
  post: CampaignPostValues;
  /** Its place among them, from 1, and how many there are. */
  n: number;
  total: number;
  /** There is no room for another one. */
  full: boolean;
  onEdit: () => void;
  onDuplicate: () => void;
  onMove: (way: Way) => void;
  onRemove: () => Promise<void>;
}

/** One post in the list, with everything that can be done to it. Its place is changed with buttons, so a keyboard can. */
export default function PostCard({ channel, post, n, total, full, onEdit, onDuplicate, onMove, onRemove }: Readonly<Props>) {
  const { t } = useTranslation();
  const vars = { n };

  return (
    <PostSummary
      channel={channel}
      post={post}
      n={n}
      actions={
        <Stack
          direction={{ xs: 'row', sm: 'column' }}
          role="group"
          aria-label={t('marketing.campaigns.social.posts.actionsOf', { vars })}
          sx={{ alignItems: 'center', flexWrap: 'wrap' }}
        >
          <DuncitIconButton size="small" aria-label={t('marketing.campaigns.social.posts.editOf', { vars })} onClick={onEdit}>
            <EditIcon fontSize="small" />
          </DuncitIconButton>
          <DuncitIconButton size="small" aria-label={t('marketing.campaigns.social.posts.duplicateOf', { vars })} disabled={full} onClick={onDuplicate}>
            <ContentCopyIcon fontSize="small" />
          </DuncitIconButton>
          <DuncitIconButton id={moveButtonId(post.key, -1)} size="small" aria-label={t('marketing.campaigns.social.posts.earlierOf', { vars })} disabled={n === 1} onClick={() => onMove(-1)}>
            <ArrowUpwardIcon fontSize="small" />
          </DuncitIconButton>
          <DuncitIconButton id={moveButtonId(post.key, 1)} size="small" aria-label={t('marketing.campaigns.social.posts.laterOf', { vars })} disabled={n === total} onClick={() => onMove(1)}>
            <ArrowDownwardIcon fontSize="small" />
          </DuncitIconButton>
          <DuncitIconButton size="small" color="error" aria-label={t('marketing.campaigns.social.posts.removeOf', { vars })} onClick={onRemove}>
            <DeleteOutlineIcon fontSize="small" />
          </DuncitIconButton>
        </Stack>
      }
    />
  );
}
