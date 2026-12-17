import { useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router';
import { logs } from '@duncit/logs';
import { venueSmartPath, type VenueSmartHostProps, type VenueSmartPlace } from '@duncit/venue-smart/common';

/** What mWeb hands every Venue Smart tool: its logger, and its routes for the tool's links (the Partners console's twin). */
export function useVenueSmartHost(): VenueSmartHostProps {
  const navigate = useNavigate();
  const onNavigate = useCallback((place: VenueSmartPlace) => navigate(venueSmartPath(place)), [navigate]);
  return useMemo(() => ({ logger: logs.mWeb, onNavigate }), [onNavigate]);
}
