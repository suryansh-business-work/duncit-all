import { useState, type ReactNode } from 'react';
import { Linking } from 'react-native';
import { Text, XStack, YStack } from 'tamagui';
import { hostVenueAddress } from '@duncit/utils';

import { ExternalVenueNotice } from '@/components/details/ExternalVenueNotice';
import { JoinMeetingButton } from '@/components/details/JoinMeetingButton';
import { PodMetaRow } from '@/components/details/PodMetaRow';
import { RowLink } from '@/components/details/RowLink';
import { MapEmbed } from '@/components/MapEmbed';
import { SurfaceCard } from '@/components/SurfaceCard';
import { AIRY_SPACE, DateBlock, TicketEdge } from '@/components/ui-standard';
import { useDateFormat } from '@/hooks/useDateFormat';
import type { PodDetail, PodLocation, PodVenue } from '@/hooks/useDetails';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';
import { formatMeetingPlatform } from '@/utils/pod-format';

interface Props {
  pod: PodDetail;
  venue: PodVenue | null;
  location: PodLocation | null;
  onOpenVenue: (venueId: string) => void;
  /** Fetches the meeting link through `joinPodMeeting` — the call that marks
   * the booking present — and resolves with the URL to open. */
  onJoinMeeting: () => Promise<string>;
  /** The ticket's last row: who is going. */
  children?: ReactNode;
}

function venueParts(v: PodVenue): string[] {
  return [
    v.venue_name,
    v.address_line1,
    v.address_line2,
    v.locality,
    v.city,
    v.state,
    v.postal_code,
    v.country,
  ].filter((p): p is string => !!p);
}

/** A row's main line. */
function Value({ children }: Readonly<{ children: string }>) {
  return (
    <Text fontSize={16} lineHeight={24} fontWeight="600" color="$color">
      {children}
    </Text>
  );
}

/** The pod's ticket: the date, the day and the times over the tear line, then
 * where it is (or how to join, for a virtual pod) with its map one tap away,
 * and who is going. RN port of mWeb's PodMapSection — handles both pod modes
 * and degrades gracefully. */
export function PodSchedule({
  pod,
  venue,
  location,
  onOpenVenue,
  onJoinMeeting,
  children,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatPattern, formatDate, formatTime } = useDateFormat();
  const [mapOpen, setMapOpen] = useState(false);
  const isVirtual = pod.pod_mode === 'VIRTUAL';
  const zone = location?.location_zones.find((z) => z.zone_name === pod.zone_name);
  const pincode = zone?.pincode || location?.location_pincode || '';
  // The host's own venue, not onboarded on Duncit: what they entered, and a warning.
  const hostVenue = isVirtual ? null : pod.host_venue;
  const areaName = venue ? venue.venue_name : location?.location_name || pod.zone_name || '';
  const placeName = hostVenue?.name ?? areaName;
  const venueAddress = venue ? venueParts(venue).slice(1).join(', ') : '';
  const address = hostVenue ? hostVenueAddress(hostVenue) : venueAddress;
  let mapQuery: string;
  if (venue) {
    mapQuery =
      venue.lat != null && venue.lng != null
        ? `${venue.lat},${venue.lng}`
        : venueParts(venue).join(', ');
  } else {
    mapQuery = [pod.zone_name, location?.location_name, pincode, 'India']
      .filter(Boolean)
      .join(', ');
  }
  const start = pod.pod_date_time;
  const ends = pod.pod_end_date_time ? formatTime(pod.pod_end_date_time) : '';

  return (
    <SurfaceCard
      testID="pod-schedule"
      marginHorizontal={AIRY_SPACE.gutter}
      padding={0}
      paddingBottom={16}
      borderWidth={0}
      overflow="hidden"
    >
      <XStack alignItems="center" gap={16} padding={16} paddingBottom={8}>
        <DateBlock
          day={formatPattern(pod.pod_date_time, 'dd')}
          month={formatPattern(pod.pod_date_time, 'MMM')}
        />
        <YStack flex={1} minWidth={0}>
          <Value>
            {start
              ? `${formatPattern(start, 'EEEE')}, ${formatTime(start)}`
              : t('mweb.podDetails.datePending')}
          </Value>
          {start ? (
            <Text testID="pod-schedule-date" fontSize={13} lineHeight={20} color="$muted">
              {[formatDate(start), ends ? t('mweb.home.endsAt', { vars: { time: ends } }) : '']
                .filter(Boolean)
                .join(' · ')}
            </Text>
          ) : null}
        </YStack>
      </XStack>
      <TicketEdge />
      <YStack gap={16} paddingHorizontal={16} paddingTop={8}>
        {isVirtual ? (
          <PodMetaRow icon="videocam">
            <Value>{formatMeetingPlatform(pod.meeting_platform, t)}</Value>
            {/* The link is only on the pod for joined members; opening it goes
                through the mutation so the member is marked present. */}
            {pod.meeting_url ? (
              <JoinMeetingButton onJoinMeeting={onJoinMeeting} />
            ) : (
              <Text fontSize={13} lineHeight={20} color="$muted">
                {t('mweb.podDetails.meetingLinkAfterJoin')}
              </Text>
            )}
            {pod.meeting_notes ? (
              <Text fontSize={13} lineHeight={20} color="$muted">
                {pod.meeting_notes}
              </Text>
            ) : null}
          </PodMetaRow>
        ) : (
          <>
            {hostVenue ? <ExternalVenueNotice venue={hostVenue} /> : null}
            <PodMetaRow icon="place">
              <YStack>
                <Value>{placeName || '—'}</Value>
                {address ? (
                  <Text fontSize={13} lineHeight={20} color="$muted">
                    {address}
                  </Text>
                ) : null}
              </YStack>
              <XStack gap={24}>
                {hostVenue ? (
                  <RowLink
                    testID="pod-host-venue-maps"
                    label={t('mweb.podDetails.openInMaps')}
                    icon="chevron-right"
                    onPress={() => fireAndForget(Linking.openURL(hostVenue.maps_url))}
                  />
                ) : null}
                {placeName && !hostVenue ? (
                  <RowLink
                    testID="pod-map-toggle"
                    label={t('mweb.podDetails.map')}
                    icon={mapOpen ? 'expand-less' : 'expand-more'}
                    expanded={mapOpen}
                    onPress={() => setMapOpen((open) => !open)}
                  />
                ) : null}
                {venue ? (
                  <RowLink
                    testID="pod-venue-details"
                    label={t('mweb.podDetails.venueDetails')}
                    icon="chevron-right"
                    onPress={() => onOpenVenue(venue.id)}
                  />
                ) : null}
              </XStack>
            </PodMetaRow>
            {mapOpen ? <MapEmbed query={mapQuery} /> : null}
          </>
        )}
        {children}
      </YStack>
    </SurfaceCard>
  );
}
