import { useState, type ReactNode } from 'react';
import { Avatar, Box, ButtonBase, Stack, Typography } from '@mui/material';
import PlaceIcon from '@mui/icons-material/PlaceOutlined';
import FollowListDialog from '../../components/FollowListDialog';
import { SURFACE_SX } from '../../theme';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  user: {
    user_id: string;
    username?: string;
    full_name?: string;
    profile_photo?: string;
    bio?: string;
    city?: string;
    zone?: string;
    followers_count?: number;
    following_count?: number;
    posts_count?: number | null;
  };
  viewerId?: string;
  /** What the viewer can do here (follow, or the owner's shortcuts). */
  children?: ReactNode;
}

const STAT_SX = { flex: 1, flexDirection: 'column', alignItems: 'flex-start', display: 'flex', px: 1.5, py: 1 } as const;

/** One count. It is a button only when it opens a list (Posts does not). */
function CountStat({
  value,
  label,
  onClick,
  testId,
}: Readonly<{ value: number; label: string; onClick?: () => void; testId: string }>) {
  const words = (
    <>
      <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600 }}>
        {label}
      </Typography>
      <Typography sx={{ display: 'block', fontSize: 22, fontWeight: 700, lineHeight: 1.2 }}>
        {value}
      </Typography>
    </>
  );
  if (!onClick) {
    return (
      <Box data-testid={testId} sx={STAT_SX}>
        {words}
      </Box>
    );
  }
  return (
    <ButtonBase data-testid={testId} onClick={onClick} sx={STAT_SX}>
      {words}
    </ButtonBase>
  );
}

export default function PublicProfileHeader({ user, viewerId, children }: Readonly<Props>) {
  const { t } = useTranslation();
  const [followTab, setFollowTab] = useState<'followers' | 'following' | null>(null);

  return (
    <Stack data-testid="public-profile-header" spacing={2} sx={{ ...SURFACE_SX, alignItems: 'center', p: 2 }}>
      <Avatar
        data-testid="public-profile-header-avatar"
        alt=""
        src={user.profile_photo || undefined}
        sx={{ width: 88, height: 88, fontSize: 34, fontWeight: 600, bgcolor: 'primary.main', color: 'primary.contrastText' }}
      >
        {user.full_name?.[0]?.toUpperCase() ?? '?'}
      </Avatar>
      <Box sx={{ width: '100%', textAlign: 'center' }}>
        <Typography data-testid="public-profile-header-name" component="h1" sx={{ fontSize: 22, fontWeight: 600, lineHeight: 1.2 }}>
          {user.full_name || 'Duncit user'}
        </Typography>
        {user.username && (
          <Typography variant="body2" sx={{ color: 'text.secondary', fontWeight: 500, mt: 0.5 }}>
            @{user.username}
          </Typography>
        )}
        {(user.city || user.zone) && (
          <Stack
            direction="row"
            spacing={0.5}
            sx={{ alignItems: 'center', justifyContent: 'center', color: 'text.secondary', mt: 0.5 }}
          >
            <PlaceIcon aria-hidden sx={{ fontSize: 16 }} />
            <Typography variant="body2">{[user.zone, user.city].filter(Boolean).join(', ')}</Typography>
          </Stack>
        )}
        {user.bio && (
          <Typography variant="body2" sx={{ mt: 1, px: 1, whiteSpace: 'pre-wrap' }}>
            {user.bio}
          </Typography>
        )}
      </Box>
      <Stack direction="row" sx={{ width: '100%' }}>
        {typeof user.posts_count === 'number' && (
          <CountStat testId="public-profile-header-stat-posts" value={user.posts_count} label={t('mweb.profile.tabPosts')} />
        )}
        <CountStat
          testId="public-profile-header-stat-followers"
          value={user.followers_count ?? 0}
          label={t('mweb.followList.followers')}
          onClick={() => setFollowTab('followers')}
        />
        <CountStat
          testId="public-profile-header-stat-following"
          value={user.following_count ?? 0}
          label={t('mweb.follow.following')}
          onClick={() => setFollowTab('following')}
        />
      </Stack>
      <Box data-testid="public-profile-header-actions" sx={{ width: '100%', '&:empty': { display: 'none' } }}>
        {children}
      </Box>
      <FollowListDialog
        open={followTab !== null}
        onClose={() => setFollowTab(null)}
        userId={user.user_id}
        initialTab={followTab ?? 'followers'}
        viewerId={viewerId}
      />
    </Stack>
  );
}
