import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { OwnVenueNextSteps } from '@/components/host-request-toast/OwnVenueNextSteps';
import { SurfaceCard } from '@/components/SurfaceCard';
import type { PodPendingView } from '@/hooks/usePodPendingView';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { OwnVenueFixDialog } from './OwnVenueFixDialog';

const STATES = {
  PENDING: {
    icon: 'hourglass-top',
    tone: 'warning',
    title: 'mweb.hostVenue.pendingTitle',
    body: 'mweb.hostVenue.pendingBody',
  },
  REJECTED: {
    icon: 'cancel',
    tone: 'danger',
    title: 'mweb.hostVenue.rejectedTitle',
    body: 'mweb.hostVenue.rejectedBody',
  },
  APPROVED: {
    icon: 'check-circle',
    tone: 'success',
    title: 'mweb.hostVenue.approvedTitle',
    body: 'mweb.hostVenue.approvedBody',
  },
  CLOSED: {
    icon: 'event-busy',
    tone: 'warning',
    title: 'mweb.hostVenue.closedTitle',
    body: 'mweb.hostVenue.closedBody',
  },
} as const;

interface Props {
  podId: string;
  venue: NonNullable<PodPendingView['pod']['host_venue']>;
  onSent: () => void;
}

/** Where Duncit's review of the host's own venue stands, with the reason and the
 * ways on when rejected. mWeb twin: OwnVenueReviewCard. */
export function OwnVenueReviewCard({ podId, venue, onSent }: Readonly<Props>) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const [fixing, setFixing] = useState(false);
  const state = STATES[venue.closed ? 'CLOSED' : venue.review_status];
  const rejected = venue.review_status === 'REJECTED';

  return (
    <YStack gap={8}>
      <SurfaceCard testID="own-venue-review" gap={10}>
        <XStack gap={12} alignItems="flex-start">
          <MaterialIcons name={state.icon} size={24} color={colors[state.tone]} />
          <YStack flex={1} gap={4}>
            <Text fontSize={16} fontWeight="600" color="$color">
              {t(state.title)}
            </Text>
            {rejected && venue.rejection_reason ? (
              <Text testID="own-venue-reason" fontSize={13} fontWeight="600" color="$color">
                {t('mweb.hostVenue.reason', { vars: { reason: venue.rejection_reason } })}
              </Text>
            ) : null}
            <Text fontSize={13} color="$muted" lineHeight={18}>
              {t(state.body)}
            </Text>
          </YStack>
        </XStack>
      </SurfaceCard>
      {rejected && !venue.closed ? (
        <OwnVenueNextSteps podId={podId} onFix={() => setFixing(true)} onSent={onSent} />
      ) : null}
      {fixing ? (
        <OwnVenueFixDialog
          podId={podId}
          venue={venue}
          onClose={() => setFixing(false)}
          onSent={() => {
            setFixing(false);
            onSent();
          }}
        />
      ) : null}
    </YStack>
  );
}
