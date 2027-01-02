import { useParams } from 'react-router';
import { Box } from '@mui/material';
import { ClubHostDetailView } from '@duncit/club-hosts';
import HostPodsList from './HostPodsList';

/**
 * Club Studio › a club › Hosts › one host — the Partners console's host page
 * from @duncit/club-hosts (contact card, score, engagement status, pods), with
 * the host's pods drawn as mWeb's card list (rule 27).
 */
export default function ClubHostDetailPage() {
  const { clubId = '', userId = '' } = useParams();
  return (
    <Box data-testid="club-host-detail-page" sx={{ maxWidth: 760, mx: 'auto', width: '100%' }}>
      <ClubHostDetailView
        clubId={clubId}
        userId={userId}
        appearance="member"
        hostsPath={`/clubs/${clubId}/hosts`}
        renderPods={(list) => <HostPodsList key={list.tab} clubId={clubId} hostId={userId} {...list} />}
      />
    </Box>
  );
}
