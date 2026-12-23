import { useQuery } from '@apollo/client/react';
import { useReread } from '../../common/host';
import LoadState from '../../common/LoadState';
import { GOOGLE_STATUS } from '../reputation.documents';
import GoogleStatusCard from './GoogleStatusCard';

/** Where the venue's Google Business Profile link stands, with Connect, Disconnect and the location to use. */
export default function GooglePanel({ venueId }: Readonly<{ venueId: string }>) {
  const reread = useReread();
  const { data, error, refetch } = useQuery(GOOGLE_STATUS, { variables: { venue_id: venueId } });
  const status = data?.venueGoogleStatus;
  return (
    <LoadState loading={!status} error={status ? null : error} failedKey="venueSmartCameras.common.loadFailed" onRetry={reread(refetch, 'reputation.google')} testId="reputation-google">
      {status ? <GoogleStatusCard venueId={venueId} status={status} /> : null}
    </LoadState>
  );
}
