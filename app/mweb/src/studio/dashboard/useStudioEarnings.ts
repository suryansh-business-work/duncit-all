import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { fireAndForget, logs } from '@duncit/logs';
import { studioEarningsOfBrand, studioEarningsOfSection, type StudioEarnings, type StudioHomeId } from '@duncit/utils';
import type { InsightWindow } from '@duncit/venue-smart/insights';
import { STUDIO_BRAND_EARNINGS, STUDIO_EARNINGS } from './queries';

export interface EarningsState {
  earnings: StudioEarnings | null;
  failed: boolean;
  retry: () => void;
}

/**
 * A studio's earnings over the dashboard's period, asked again when the period
 * or (in Venue Studio) the picked venue changes. Venue Studio waits for a
 * venue: its figures are always one venue's. Native twin: useStudioEarnings.
 */
export function useStudioEarnings(id: StudioHomeId, window: InsightWindow, venueId: string | null): EarningsState {
  const range = { from: window.from, to: window.to };
  const brand = useQuery(STUDIO_BRAND_EARNINGS, { variables: range, skip: id !== 'brand', fetchPolicy: 'cache-and-network' });
  const partner = useQuery(STUDIO_EARNINGS, {
    variables: {
      ...range,
      venue_id: id === 'venue' ? venueId : null,
      venue: id === 'venue',
      host: id === 'host',
      club: id === 'club',
    },
    skip: id === 'brand' || (id === 'venue' && !venueId),
    fetchPolicy: 'cache-and-network',
  });
  const earnings = useMemo(() => {
    if (id === 'brand') return brand.data ? studioEarningsOfBrand(brand.data.publicFinanceSettings.currency_symbol, brand.data.partnerEcommStats) : null;
    return partner.data ? studioEarningsOfSection(partner.data.publicFinanceSettings.currency_symbol, partner.data.partnerDashboard[id]) : null;
  }, [id, brand.data, partner.data]);
  const asked = id === 'brand' ? brand : partner;
  return {
    earnings,
    failed: !earnings && !!asked.error,
    retry: () => fireAndForget(asked.refetch(), logs.mWeb, 'studio-dashboard', 'loadEarnings'),
  };
}
