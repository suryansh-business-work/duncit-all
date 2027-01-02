import { useEffect, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { useLocation, useNavigate } from 'react-router';
import { Alert, Box, CircularProgress, Snackbar, Stack } from '@mui/material';
import { ME_AND_POSTS } from './queries';
import PostDialog from './PostDialog';
import AddPostFab from './AddPostFab';
import EmailVerificationForm from './email-verification-form';
import ProfileShortcuts from './ProfileShortcuts';
import ProfileTopBar from './ProfileTopBar';
import ProfileHeader from './ProfileHeader';
import ProfileBadgesStrip from './ProfileBadgesStrip';
import ProfilePostsGrid from './ProfilePostsGrid';
import UploadDialog from './UploadDialog';
import { ProfilePodsPanel, ProfileTabs, useProfileTabs } from '../../components/profile-tabs';
import { useTranslation } from '../../i18n/useTranslation';

export default function ProfilePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { data, loading, error, refetch } = useQuery<any>(ME_AND_POSTS, {
    fetchPolicy: 'cache-and-network',
  });
  const [openPostId, setOpenPostId] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [snack, setSnack] = useState<string | null>(null);

  const me = data?.me;
  const posts = data?.myPosts ?? [];
  const isHost = ((me?.roles ?? []) as string[]).includes('HOST');
  const tabs = useProfileTabs(isHost, true);

  const verifyEmailRequested = new URLSearchParams(location.search).has('verifyEmail');

  useEffect(() => {
    if (!verifyEmailRequested) return;
    globalThis.requestAnimationFrame(() => {
      document.getElementById('email-verification')?.scrollIntoView({ block: 'start' });
    });
  }, [verifyEmailRequested, me?.is_email_verified]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('newPost') !== '1') return;
    setUploadOpen(true);
    params.delete('newPost');
    navigate({ pathname: location.pathname, search: params.toString() }, { replace: true });
  }, [location.pathname, location.search, navigate]);

  if (loading && !data) {
    return (
      <Stack
        data-testid="profile-page-loading"
        sx={{
          alignItems: "center",
          p: 6
        }}>
        <CircularProgress aria-label={t('mweb.a11y.loading')} />
      </Stack>
    );
  }
  if (error || !me) {
    return (
      <Alert data-testid="profile-page-error" severity="error">
        {error?.message ?? 'Unable to load profile'}
      </Alert>
    );
  }

  return (
    <Stack data-testid="profile-page" spacing={3} sx={{ maxWidth: 935, mx: 'auto', pb: 10 }}>
      <ProfileTopBar username={me.username ?? null} onSettings={() => navigate('/account')} />
      <ProfileHeader
        me={me}
        postsCount={posts.length}
        onEdit={() => navigate('/account')}
        onChanged={() => refetch()}
      />

      {/* Directly under the followers / following row in the header — the
          badges a member has actually earned, with the full catalogue one tap
          away on /badges. */}
      <ProfileBadgesStrip />
      <ProfileShortcuts me={me} onSaved={() => refetch()} />
      {/* Renders nothing once the email is verified, bar its success dialog. */}
      <EmailVerificationForm
        email={me.email}
        verified={me.is_email_verified}
        onVerified={() => refetch()}
        autoSend={verifyEmailRequested}
      />
      {/* The tabs stay put once reached. */}
      <Box sx={{ position: 'sticky', top: 0, zIndex: 4, bgcolor: 'background.default' }}>
        <ProfileTabs tabs={tabs} />
      </Box>
      {tabs.value === 'posts' && (
        <Box data-testid="profile-posts-panel">
          <ProfilePostsGrid posts={posts} onOpenPost={setOpenPostId} onNewPost={() => setUploadOpen(true)} />
          <AddPostFab onClick={() => setUploadOpen(true)} />
        </Box>
      )}
      {tabs.value === 'joined' && <ProfilePodsPanel userId={me.user_id} kind="joined" />}
      {tabs.value === 'hosted' && isHost && <ProfilePodsPanel userId={me.user_id} kind="hosted" />}

      <PostDialog
        postId={openPostId}
        meId={me.user_id}
        onClose={() => setOpenPostId(null)}
        onDeleted={() => {
          setOpenPostId(null);
          refetch();
        }}
      />

      <UploadDialog
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onSuccess={(msg) => {
          setUploadOpen(false);
          setSnack(msg);
          refetch();
        }}
        onError={(msg) => setSnack(msg)}
      />

      <Snackbar
        data-testid="profile-page-toast"
        open={!!snack}
        autoHideDuration={3500}
        onClose={() => setSnack(null)}
        message={snack ?? ''}
      />
    </Stack>
  );
}
