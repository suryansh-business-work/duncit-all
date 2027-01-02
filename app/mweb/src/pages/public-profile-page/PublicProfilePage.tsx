import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { useEntityPageMeta } from '../../app/pageMeta';
import { useNavigate, useParams } from 'react-router';
import { Alert, Skeleton, Stack, Typography } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBackRounded';
import { DuncitIconButton } from '@duncit/buttons';
import ProfileFollowActions from './ProfileFollowActions';
import ProfileFollowRequest from './ProfileFollowRequest';
import ProfileActionsMenu from './ProfileActionsMenu';
import PublicProfileHeader from './PublicProfileHeader';
import PublicProfileOwnerActions from './PublicProfileOwnerActions';
import PublicProfileBadges from './PublicProfileBadges';
import PublicProfilePosts from './PublicProfilePosts';
import { useTranslation } from '../../i18n/useTranslation';

const PUBLIC_PROFILE = gql`
  query PublicProfile($user_id: ID!) {
    publicUserProfile(user_id: $user_id) {
      user_id
      username
      full_name
      first_name
      last_name
      profile_photo
      bio
      city
      zone
      followers_count
      following_count
      posts_count
      is_private
      is_following
      follow_status
      follows_viewer
      inbound_request_id
      can_view_content
      is_host
      blocked_by_viewer
    }
    me {
      user_id
      following_user_ids
    }
  }
`;

export default function PublicProfilePage() {
  const { t } = useTranslation();
  // `/u/:handle` carries the @username, and a raw user id for every link
  // shared before handles existed. `publicUserProfile` resolves both, so the
  // page passes it straight through.
  const { handle = '' } = useParams();
  const navigate = useNavigate();
  const { data, loading, error, refetch } = useQuery<any>(PUBLIC_PROFILE, {
    variables: { user_id: handle },
    fetchPolicy: 'cache-and-network',
  });
  useEntityPageMeta(data?.publicUserProfile?.full_name);

  if (loading && !data) {
    return (
      <Stack data-testid="public-profile-page-loading" spacing={2} sx={{ pt: 2, alignItems: 'center' }}>
        <Skeleton variant="circular" width={88} height={88} />
        <Skeleton width="60%" height={32} />
        <Skeleton width="40%" />
      </Stack>
    );
  }

  if (error) {
    return (
      <Alert data-testid="public-profile-page-error" severity="error">
        {error.message}
      </Alert>
    );
  }
  const u = data?.publicUserProfile;
  if (!u) {
    return (
      <Alert data-testid="public-profile-page-not-found" severity="warning">
        {t('mweb.publicProfile.userNotFound')}
      </Alert>
    );
  }
  const isOwner = data?.me?.user_id && data.me.user_id === u.user_id;
  // Block / Report need a signed-in viewer, and make no sense on your own profile.
  const canAct = !!data?.me?.user_id && !isOwner;
  const blocked = Boolean(u.blocked_by_viewer);

  return (
    <Stack data-testid="public-profile-page" spacing={3} sx={{ pb: 4 }}>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
        <DuncitIconButton
          data-testid="public-profile-page-back"
          onClick={() => navigate(-1)}
          aria-label={t('mweb.common.goBack')}
          sx={{ width: 40, height: 40, minHeight: 40, bgcolor: 'background.paper', color: 'text.primary' }}
        >
          <ArrowBackIcon fontSize="small" />
        </DuncitIconButton>
        <Typography data-testid="public-profile-page-title" component="h2" sx={{ fontSize: 17, fontWeight: 600 }}>
          {t('mweb.publicProfile.profile')}
        </Typography>
        {canAct && (
          <Stack sx={{ ml: 'auto' }}>
            <ProfileActionsMenu profile={u} onChanged={refetch} />
          </Stack>
        )}
      </Stack>

      {!isOwner && !blocked && u.inbound_request_id && (
        <ProfileFollowRequest requestId={u.inbound_request_id} onChanged={refetch} />
      )}

      <PublicProfileHeader user={u} viewerId={data?.me?.user_id}>
        {!isOwner && !blocked && <ProfileFollowActions profile={u} onChanged={refetch} />}
        {isOwner && <PublicProfileOwnerActions />}
      </PublicProfileHeader>
      {blocked && (
        <Alert data-testid="public-profile-blocked" severity="info">
          {t('contentReport.blockedNotice')}
        </Alert>
      )}
      <PublicProfileBadges userId={u.user_id} />
      <PublicProfilePosts
        userId={u.user_id}
        canView={isOwner || u.can_view_content !== false}
        meId={data?.me?.user_id ?? ''}
        name={u.full_name || u.username || ''}
        photo={u.profile_photo}
        isHost={Boolean(u.is_host)}
        isOwner={Boolean(isOwner)}
      />
    </Stack>
  );
}
