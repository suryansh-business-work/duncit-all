import { Box, ButtonBase, Stack, Typography } from '@mui/material';
import ChatBubbleIcon from '@mui/icons-material/ChatBubble';
import FavoriteIcon from '@mui/icons-material/Favorite';
import { radii } from '@duncit/auth-tokens';
import { MEDIA_SCRIM } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';

export interface ProfileGridPost {
  id: string;
  image_url: string;
  caption?: string | null;
  likes_count: number;
  comments_count: number;
}

const COUNT_SX = { fontSize: 11.5, fontWeight: 700 } as const;

/** One post on the profile grid, with its likes on the photo. Native twin:
 * components/profile/ProfilePostTile. */
export default function ProfilePostTile({
  post,
  ratio,
  onOpen,
}: Readonly<{ post: ProfileGridPost; ratio: number; onOpen: () => void }>) {
  const { t } = useTranslation();
  return (
    <ButtonBase
      data-testid={`profile-posts-grid-post-${post.id}`}
      onClick={onOpen}
      sx={{
        display: 'block',
        width: '100%',
        aspectRatio: String(ratio),
        position: 'relative',
        overflow: 'hidden',
        borderRadius: `${radii.xs}px`,
        bgcolor: 'action.hover',
      }}
    >
      <Box
        component="img"
        src={post.image_url}
        alt={post.caption || t('mweb.common.openPost')}
        loading="lazy"
        sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
      />
      <Stack
        component="span"
        direction="row"
        spacing={0.5}
        sx={{
          position: 'absolute',
          left: 8,
          bottom: 8,
          alignItems: 'center',
          px: 1,
          py: 0.25,
          borderRadius: 999,
          bgcolor: MEDIA_SCRIM.text,
          color: 'common.white',
        }}
      >
        <FavoriteIcon sx={{ fontSize: 13 }} />
        <Typography component="span" data-testid={`profile-posts-grid-post-${post.id}-likes`} sx={COUNT_SX}>
          {post.likes_count}
        </Typography>
        {post.comments_count > 0 && (
          <>
            <ChatBubbleIcon sx={{ fontSize: 12 }} />
            <Typography component="span" data-testid={`profile-posts-grid-post-${post.id}-comments`} sx={COUNT_SX}>
              {post.comments_count}
            </Typography>
          </>
        )}
      </Stack>
    </ButtonBase>
  );
}
