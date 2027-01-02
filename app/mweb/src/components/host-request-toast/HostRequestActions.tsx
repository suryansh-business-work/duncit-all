import { useState } from 'react';
import { Stack } from '@mui/material';
import StorefrontIcon from '@mui/icons-material/Storefront';
import { DuncitButton } from '@duncit/buttons';
import type { HostVenueRequestUpdate } from '@duncit/utils';

import VenueRequestReach from '../../pages/host-manage-page/venue-requests/VenueRequestReach';
import { useTranslation } from '../../i18n/useTranslation';
import HostQuickResubmit from './HostQuickResubmit';

interface Props {
  podId: string;
  update: HostVenueRequestUpdate | null;
  /** The venue on the pod: left out of the picker unless the request only ran out of time. */
  venueId: string;
  /** The new request went out. */
  onSent: () => void;
}

/**
 * What a host can do beside answering the venue: send the pod to a different
 * venue in fast mode, or reach the venue (its chat and contact card, which the
 * venue chat already shows a host). Shared by the home card and the slot
 * request page.
 */
export default function HostRequestActions({ podId, update, venueId, onSent }: Readonly<Props>) {
  const { t } = useTranslation();
  const [picking, setPicking] = useState(false);
  return (
    <Stack spacing={1} data-testid="host-request-actions">
      <DuncitButton variant="contained" fullWidth startIcon={<StorefrontIcon />} onClick={() => setPicking(true)} data-testid="host-request-choose-venue">
        {t('mweb.hostRequestToast.chooseVenue')}
      </DuncitButton>
      <VenueRequestReach podId={podId} />
      {picking && (
        <HostQuickResubmit
          podId={podId}
          update={update}
          excludeVenueId={update?.kind === 'EXPIRED' ? undefined : venueId}
          onClose={() => setPicking(false)}
          onSent={() => {
            setPicking(false);
            onSent();
          }}
        />
      )}
    </Stack>
  );
}
