import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { STUDIO_OPTIONS_ENTRY } from '@duncit/utils';

import { VenueRequestCard } from '@/components/venue-request-toast/VenueRequestCard';
import { useMe } from '@/hooks/useMe';

import { HostRequestSheet } from './HostRequestSheet';
import { useHostLook, type HostRow } from './useHostLook';
import { useHostRequests } from './useHostRequests';

/** The home screens: the member's and a studio app's tab, the host studio and its dashboard. */
const HOME_ROUTES: ReadonlySet<string> = new Set([
  'HomeTab',
  STUDIO_OPTIONS_ENTRY.HOST.route,
  'HostDashboard',
]);

/**
 * What the host has to hear about their venue requests — countered, rejected or
 * cancelled by the clock — in the same card as the venue's waiting requests, on
 * a home screen. Opening one answers it in a sheet, without leaving the screen.
 * mWeb twin: components/host-request-toast.
 */
export function HostRequestToast({ route }: Readonly<{ route: string }>) {
  const host = !!useMe().data?.me?.roles?.includes('HOST');
  const enabled = host && HOME_ROUTES.has(route);
  const rows = useHostRequests(enabled, route);
  const shown = useHostLook(rows);
  // Kept apart from the rows: answering takes the row away while the sheet is still finishing.
  const [opened, setOpened] = useState<HostRow | null>(null);
  const announcement = shown?.title ?? '';

  // It appears without taking focus, so say it (WCAG 4.1.3).
  useEffect(() => {
    if (announcement) AccessibilityInfo.announceForAccessibility(announcement);
  }, [announcement]);
  // Leaving home (to the chat, the request screen) puts the sheet away for good.
  useEffect(() => {
    if (!enabled) setOpened(null);
  }, [enabled]);

  if (!enabled) return null;
  return (
    <>
      {shown ? (
        <VenueRequestCard
          look={shown.look}
          title={shown.title}
          requests={rows}
          replayKey={`${route}:${rows.length}`}
          onOpen={setOpened}
        />
      ) : null}
      {opened ? (
        <HostRequestSheet key={opened.pod_id} update={opened} onClose={() => setOpened(null)} />
      ) : null}
    </>
  );
}
