import { useEffect } from 'react';
import { AccessibilityInfo } from 'react-native';

import { ErrorBoundary } from '@/components/ErrorBoundary';
import { HostRequestToast } from '@/components/host-request-toast';
import { useMe } from '@/hooks/useMe';
import { useTranslation } from '@/hooks/useTranslation';

import { useVenueLook } from './look';
import { openVenueRequest } from './openVenueRequest';
import { ToastNotice } from './ToastNotice';
import { ToastStack } from './ToastStack';
import { useFocusedRoute } from './useFocusedRoute';
import { useVenueRequests } from './useVenueRequests';
import { VenueRequestCard } from './VenueRequestCard';

/** The screens that already list every request: the card stays out of their way. */
const REQUEST_ROUTES: ReadonlySet<string> = new Set(['VenueSlotRequests', 'VenueEventRequests']);

function VenueRequests({ route }: Readonly<{ route: string }>) {
  const { t } = useTranslation();
  const look = useVenueLook();
  const owner = !!useMe().data?.me?.roles?.includes('VENUE_OWNER');
  const requests = useVenueRequests(owner && !REQUEST_ROUTES.has(route), route);
  const count = requests.length;
  const many = t('mweb.venueRequestToast.titleMany', { vars: { count } });
  const title = count === 1 ? t('mweb.venueRequestToast.titleOne') : many;
  const announcement = count ? title : '';

  // It appears without taking focus, so say it (WCAG 4.1.3).
  useEffect(() => {
    if (announcement) AccessibilityInfo.announceForAccessibility(announcement);
  }, [announcement]);

  if (count === 0) return null;
  return (
    <VenueRequestCard
      look={look}
      title={title}
      requests={requests}
      replayKey={`${route}:${count}`}
      onOpen={openVenueRequest}
    />
  );
}

interface Props {
  /** The venue owner's booking requests — on by default. */
  venue?: boolean;
  /** The host's counters, rejections and auto-cancels, on a home screen — on by default. */
  host?: boolean;
}

function Cards({ venue, host }: Readonly<Required<Props>>) {
  const route = useFocusedRoute();
  return (
    <ToastStack onTabs={route.onTabs}>
      <ToastNotice />
      {host ? (
        <ErrorBoundary route="HostRequestToast">
          <HostRequestToast route={route.name} />
        </ErrorBoundary>
      ) : null}
      {venue ? (
        <ErrorBoundary route="VenueRequestToast">
          <VenueRequests route={route.name} />
        </ErrorBoundary>
      ) : null}
    </ToastStack>
  );
}

/**
 * The waiting cards at the foot of the app: the venue owner's booking requests on
 * every screen, and above them, on a home screen, what the host has to hear about
 * their own requests. Mounted once at the app root, inside the navigation
 * container. mWeb twin: components/venue-request-toast.
 */
export function VenueRequestToast({ venue = true, host = true }: Readonly<Props>) {
  return (
    <ErrorBoundary route="VenueRequestToast">
      <Cards venue={venue} host={host} />
    </ErrorBoundary>
  );
}
