import { useParams } from 'react-router';
import { ClubHostDetailView } from '@duncit/club-hosts';
import PartnerHostPods from './PartnerHostPods';

/**
 * Club Admin › Your Clubs › Hosts › one host — @duncit/club-hosts' host page
 * (the same one mWeb renders), with the host's pods drawn through this
 * console's own PodsTable.
 */
export default function ClubAdminHostDetailPage() {
  const { clubId = '', userId = '' } = useParams();
  return (
    <ClubHostDetailView
      clubId={clubId}
      userId={userId}
      hostsPath={`/club-admin/clubs/${clubId}/hosts`}
      renderPods={(list) => <PartnerHostPods key={list.tab} clubId={clubId} hostId={userId} {...list} />}
    />
  );
}
