import { useState, type ReactNode } from 'react';

import { EmptyState } from '@/components/EmptyState';
import { useMyVenues } from '@/hooks/useMyVenues';
import { useTranslation } from '@/hooks/useTranslation';

import { VenuePickBar } from '../shared/VenuePick';
import { PosSpinner } from './PosStates';

type VenueContent = (venueId: string) => ReactNode;

interface LoaderProps {
  retry: () => void;
  /** The page's content is not padded (a stack page), so the venue pick keeps its own gutter. */
  inset: boolean;
  children: VenueContent;
}

function VenueLoader({ retry, inset, children }: Readonly<LoaderProps>) {
  const { t } = useTranslation();
  const { venues, venue, venueId, selectVenue, isLoading, error } = useMyVenues();
  if (error) {
    return (
      <EmptyState
        testID="pos-venue-failed"
        icon="cloud-off"
        title={t('venueSmartPos.common.loadFailed')}
        hint={t('venueSmartPos.common.loadFailedHint')}
        actionLabel={t('venueSmartPos.common.retry')}
        onAction={retry}
        actionTestID="pos-venue-retry"
      />
    );
  }
  if (isLoading) return <PosSpinner testID="pos-venue-loading" />;
  if (!venueId) {
    return (
      <EmptyState
        testID="pos-no-venue"
        icon="storefront"
        title={t('venueSmartPos.common.noVenue')}
        hint={t('venueSmartPos.common.noVenueHint')}
      />
    );
  }
  return (
    <>
      <VenuePickBar venues={venues} venue={venue} onSelect={selectVenue} inset={inset} />
      {children(venueId)}
    </>
  );
}

/** The venue picked at the top of Venue Studio, or why there is none yet. Retry mounts the loader afresh. */
export function PosVenue({
  inset = false,
  children,
}: Readonly<{ inset?: boolean; children: VenueContent }>) {
  const [attempt, setAttempt] = useState(0);
  return (
    <VenueLoader key={attempt} inset={inset} retry={() => setAttempt((n) => n + 1)}>
      {children}
    </VenueLoader>
  );
}
