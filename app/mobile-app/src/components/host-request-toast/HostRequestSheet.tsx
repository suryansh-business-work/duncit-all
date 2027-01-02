import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { radii, spacing } from '@duncit/auth-tokens';
import { hostRequestTone, venueRequestsChanged } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { DuncitDialog } from '@/components/DuncitDialog';
import { Countdown } from '@/components/venue-request-toast/Countdown';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { navigationRef } from '@/navigation/navigationRef';

import { CounterSummary } from './CounterSummary';
import { HostRequestActions } from './HostRequestActions';
import { OwnVenueNextSteps } from './OwnVenueNextSteps';
import type { HostRow } from './useHostLook';

interface Props {
  update: HostRow;
  onClose: () => void;
}

const HEADLINE = {
  countered: { key: 'mweb.hostRequestToast.titleCountered', tone: 'warning' },
  rejected: { key: 'mweb.hostRequestToast.titleRejected', tone: 'danger' },
  expired: { key: 'mweb.hostRequestToast.titleExpired', tone: 'warning' },
} as const;

/** One update, answered in place: the counter's three answers, another venue, or the venue's contact. */
export function HostRequestSheet({ update, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime, formatTime } = useDateFormat();
  const colors = useThemeColors();
  const countered = update.kind === 'COUNTERED';
  const headline = HEADLINE[hostRequestTone(update.kind)];
  const done = () => {
    venueRequestsChanged();
    onClose();
  };
  const fallback =
    update.kind === 'EXPIRED'
      ? t('mweb.hostRequestToast.captionExpired')
      : t('mweb.hostRequestToast.captionRejected');
  const reason = update.reason
    ? t('mweb.hostRequestToast.reasonLabel', { vars: { reason: update.reason } })
    : fallback;

  return (
    <DuncitDialog
      open
      onClose={onClose}
      testID="host-request-sheet"
      title={t(update.own_venue ? 'mweb.hostVenue.rejectedTitle' : headline.key)}
      closeLabel={t('mweb.common.close')}
    >
      <YStack gap={spacing.md} paddingBottom={spacing.md}>
        <XStack gap={spacing.sm} justifyContent="space-between" alignItems="flex-start">
          <YStack flex={1}>
            <Text fontSize={14} fontWeight="700" color="$color">
              {`${update.venue_name} · ${update.pod_title}`}
            </Text>
            <Text fontSize={13} color="$muted">
              {`${formatDateTime(update.start_at)} – ${formatTime(update.end_at)}`}
            </Text>
          </YStack>
          {update.cancels_at === null ? null : <Countdown cancelsAt={update.cancels_at} />}
        </XStack>
        {countered ? (
          <CounterSummary
            podId={update.pod_id}
            podTitle={update.pod_title}
            venueName={update.venue_name}
            onAnswered={done}
          />
        ) : (
          <XStack
            testID="host-request-reason"
            role="alert"
            gap={spacing.sm}
            padding={spacing.md}
            borderRadius={radii.md}
            borderWidth={1}
            borderColor={`$${headline.tone}`}
          >
            <MaterialIcons name="error-outline" size={20} color={colors[headline.tone]} />
            <Text flex={1} fontSize={13} color="$color">
              {reason}
            </Text>
          </XStack>
        )}
        {update.own_venue ? (
          <OwnVenueNextSteps
            podId={update.pod_id}
            onFix={() => navigationRef.navigate('PodPending', { podId: update.pod_id })}
            onSent={onClose}
          />
        ) : (
          <HostRequestActions
            podId={update.pod_id}
            update={update}
            venueId={update.venue_id}
            onSent={onClose}
          />
        )}
        {/* No slot was asked of an external venue; "Fix venue and resend" opens that page. */}
        {update.own_venue ? null : (
          <DuncitButton
            testID="host-request-open-page"
            variant="ghost"
            fullWidth
            label={t('mweb.hostRequestToast.requestPage')}
            onPress={() => navigationRef.navigate('PodPending', { podId: update.pod_id })}
          />
        )}
      </YStack>
    </DuncitDialog>
  );
}
