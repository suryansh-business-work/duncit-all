import { useState } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import VerifiedIcon from '@mui/icons-material/Verified';
import { DuncitButton } from '@duncit/buttons';
import FollowListDialog from '../../components/FollowListDialog';
import ProfileAvatar from '../../components/profile-avatar';
import ProfileStat from './ProfileStat';
import { useRoleLabels } from '../../hooks/useRoleLabels';
import { shareProfile } from '../../utils/share';
import { useTranslation } from '../../i18n/useTranslation';

const BUTTON_SX = { flex: 1, minHeight: 40, borderRadius: 999 } as const;

interface Props {
  me: any;
  postsCount: number;
  onEdit: () => void;
  /** Refresh the page after the avatar photo/story changes. */
  onChanged?: () => void;
}

/** Profile identity — photo beside the counts, then the name, roles, bio and
 * the Edit / Share pair. Native twin: components/profile/ProfileHeader. */
export default function ProfileHeader({ me, postsCount, onEdit, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const { labelFor } = useRoleLabels();
  const displayName = me.full_name || `${me.first_name} ${me.last_name}`;
  // Every member is a USER; only what they are besides that is worth a line.
  const roles: string[] = (me.roles ?? []).filter((role: string) => role !== 'USER');
  const [followTab, setFollowTab] = useState<'followers' | 'following' | null>(null);

  return (
    <Box data-testid="profile-header" sx={{ pt: 1 }}>
      <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
        <ProfileAvatar photo={me.profile_photo} name={displayName} size={88} onChanged={onChanged} />
        {/* Centred on the photo itself: its box is 8px taller, for the story ring. */}
        <Stack direction="row" sx={{ flex: 1, minWidth: 0, alignSelf: 'flex-start', height: 88, alignItems: 'center' }}>
          <ProfileStat testId="profile-header-stat-posts" label={t('mweb.profile.tabPosts')} value={postsCount} />
          <ProfileStat
            testId="profile-header-stat-followers"
            label={t('mweb.followList.followers')}
            value={me.followers_count ?? 0}
            onClick={() => setFollowTab('followers')}
          />
          <ProfileStat
            testId="profile-header-stat-following"
            label={t('mweb.follow.following')}
            value={me.following_count ?? 0}
            onClick={() => setFollowTab('following')}
          />
        </Stack>
      </Stack>

      {/* The tick beside the NAME is the only thing that says the email is
          verified. Native shows the same mark in the same place (rule 27). */}
      <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', mt: 1 }}>
        <Typography data-testid="profile-header-name" component="h1" sx={{ fontSize: 18, fontWeight: 700, lineHeight: 1.3 }} noWrap>
          {displayName}
        </Typography>
        {me.is_email_verified && (
          <VerifiedIcon color="primary" sx={{ fontSize: 17 }} titleAccess={t('mweb.profile.otpVerifiedAnimation')} />
        )}
      </Stack>
      {roles.length > 0 && (
        <Typography data-testid="profile-header-roles" sx={{ fontSize: 12.5, lineHeight: '18px', color: 'text.secondary' }}>
          {roles.map((role) => labelFor(role)).join(' · ')}
        </Typography>
      )}
      {me.bio && (
        <Typography variant="body2" sx={{ mt: 1, whiteSpace: 'pre-wrap' }}>
          {me.bio}
        </Typography>
      )}

      <Stack direction="row" spacing={1.5} sx={{ mt: 2 }}>
        <DuncitButton data-testid="profile-header-edit" variant="contained" onClick={onEdit} sx={BUTTON_SX}>
          {t('mweb.account.editProfile')}
        </DuncitButton>
        <DuncitButton
          data-testid="profile-header-share"
          color="inherit"
          onClick={() => shareProfile(me.user_id, displayName, me.username)}
          sx={{ ...BUTTON_SX, bgcolor: 'action.hover' }}
        >
          {t('mweb.common.shareProfile')}
        </DuncitButton>
      </Stack>
      <FollowListDialog
        open={followTab !== null}
        onClose={() => setFollowTab(null)}
        userId={me.user_id}
        initialTab={followTab ?? 'followers'}
        viewerId={me.user_id}
      />
    </Box>
  );
}
