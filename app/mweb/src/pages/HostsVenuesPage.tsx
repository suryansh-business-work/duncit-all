import { useState, type ReactNode } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { Alert, Chip, CircularProgress, Stack } from '@mui/material';
import { DuncitTabs, useTabParam, type DuncitTabItem } from '@duncit/tabs';
import PageHeader from '../components/PageHeader';
import { useTranslation } from '../i18n/useTranslation';
import { followActionFor, followStatusFrom } from '@duncit/utils';
import HostList from './hosts-venues-page/HostList';
import VenueList from './hosts-venues-page/VenueList';
import {
  CANCEL_FOLLOW_REQUEST,
  FOLLOW_USER,
  PUBLIC_HOSTS,
  PUBLIC_VENUES,
  UNFOLLOW_USER,
} from './hosts-venues-page/queries';
import HostsVenuesIntroCard from './hosts-venues-page/HostsVenuesIntroCard';
import MeetingStatusCard from './hosts-venues-page/MeetingStatusCard';

type DirectoryTab = 'HOSTS' | 'VENUES';

/** A pill segmented control on the page ground: a surface track, the chosen
 * segment a green pill. Native twin: the two-tab strip in HostsVenuesScreen. */
const SEGMENTED_SX = {
  p: 0.5,
  borderRadius: 999,
  bgcolor: 'background.paper',
  border: '1px solid var(--duncit-card-border)',
  '& .MuiTab-root': { minHeight: 40, borderRadius: 999, fontWeight: 600, color: 'text.primary' },
  '& .MuiTab-root.Mui-selected': { bgcolor: 'primary.main', color: 'primary.contrastText' },
} as const;

/** Label with its live count, so the strip is built from data rather than markup. */
const countedLabel = (text: string, count: number) => (
  <Stack direction="row" spacing={1} sx={{
    alignItems: "center"
  }}>
    <span>{text}</span>
    <Chip size="small" label={count} />
  </Stack>
);

export default function HostsVenuesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const hostsQ = useQuery<any>(PUBLIC_HOSTS, { fetchPolicy: 'cache-and-network' });
  const venuesQ = useQuery<any>(PUBLIC_VENUES, { fetchPolicy: 'cache-and-network' });
  const [followUser] = useMutation<any>(FOLLOW_USER);
  const [unfollowUser] = useMutation<any>(UNFOLLOW_USER);
  const [cancelRequest] = useMutation<any>(CANCEL_FOLLOW_REQUEST);
  const [pendingFollow, setPendingFollow] = useState<string | null>(null);

  const hosts: any[] = hostsQ.data?.publicHosts ?? [];
  const venues: any[] = venuesQ.data?.publicVenues ?? [];
  const me = hostsQ.data?.me;
  const followingIds = new Set<string>((me?.following_user_ids ?? []) as string[]);
  // A host with a private profile sits in neither set until they answer — the
  // button must say Requested there, not fall back to Follow.
  const requestedIds = new Set<string>((me?.requested_user_ids ?? []) as string[]);
  const statusFor = (id: string) => followStatusFrom(followingIds, requestedIds, id);

  const directoryTabs: DuncitTabItem<DirectoryTab>[] = [
    { value: 'HOSTS', label: countedLabel('Hosts', hosts.length), testId: 'hv-tab-hosts' },
    { value: 'VENUES', label: countedLabel('Venues', venues.length), testId: 'hv-tab-venues' },
  ];
  const tabs = useTabParam<DirectoryTab>({ items: directoryTabs, fallback: 'HOSTS' });
  const tab = tabs.value;

  const toggleFollow = async (targetUserId: string) => {
    if (!targetUserId || targetUserId === me?.user_id) return;
    setPendingFollow(targetUserId);
    try {
      const mutations = {
        FOLLOW: followUser,
        UNFOLLOW: unfollowUser,
        CANCEL_REQUEST: cancelRequest,
      };
      await mutations[followActionFor(statusFor(targetUserId))]({
        variables: { user_id: targetUserId },
      });
      await hostsQ.refetch();
    } finally {
      setPendingFollow(null);
    }
  };

  let content: ReactNode;
  if (tab === 'HOSTS') {
    if (hostsQ.loading && !hostsQ.data) {
      content = (
        <Stack
          data-testid="hosts-venues-loading"
          sx={{
            alignItems: "center",
            py: 6
          }}>
          <CircularProgress aria-label={t('mweb.a11y.loading')} />
        </Stack>
      );
    } else if (hostsQ.error) {
      content = <Alert severity="error" data-testid="hosts-venues-error">{hostsQ.error.message}</Alert>;
    } else {
      content = (
        <HostList
          hosts={hosts}
          meId={me?.user_id}
          statusFor={statusFor}
          pendingUserId={pendingFollow}
          onToggleFollow={toggleFollow}
        />
      );
    }
  } else if (venuesQ.loading && !venuesQ.data) {
    content = (
      <Stack
        data-testid="hosts-venues-loading"
        sx={{
          alignItems: "center",
          py: 6
        }}>
        <CircularProgress aria-label={t('mweb.a11y.loading')} />
      </Stack>
    );
  } else if (venuesQ.error) {
    content = <Alert severity="error" data-testid="hosts-venues-error">{venuesQ.error.message}</Alert>;
  } else {
    content = (
      <VenueList
        venues={venues}
        meId={me?.user_id}
        statusFor={statusFor}
        pendingUserId={pendingFollow}
        onToggleFollow={toggleFollow}
      />
    );
  }

  return (
    <Stack spacing={1.5} sx={{ maxWidth: 960, mx: 'auto', width: '100%' }} data-testid="hosts-venues-screen">
      <PageHeader testId="hosts-venues-header" title={t('mweb.hostsVenues.hostsAndVenues')} onBack={() => navigate(-1)} />

      {/* Tabs sit right under the title, as on native. */}
      <DuncitTabs
        {...tabs}
        textColor="primary"
        slotProps={{ indicator: { sx: { display: 'none' } } }}
        sx={SEGMENTED_SX}
      />

      <HostsVenuesIntroCard />

      <MeetingStatusCard kind="HOST" />
      <MeetingStatusCard kind="VENUE" />

      {content}
    </Stack>
  );
}
