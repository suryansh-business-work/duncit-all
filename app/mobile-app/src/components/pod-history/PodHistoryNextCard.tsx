import { Linking } from 'react-native';
import { Text, XStack, YStack } from 'tamagui';
import { radii, spacing } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { coverImageUrl, daysUntil, mapDirectionsUrl } from '@duncit/utils';

import { SurfaceCard } from '@/components/SurfaceCard';
import { DateBlock } from '@/components/ui-standard';
import { useBookingFacts } from '@/hooks/useBookingFacts';
import { useTranslation } from '@/hooks/useTranslation';
import { appFormatter } from '@/utils/app-formatter';
import { formatTime } from '@/utils/date-format';
import { fireAndForget } from '@/utils/fire-and-forget';
import type { PodMembership } from '@/utils/pod-history';

import { NextCardButton } from './NextCardButton';
import { PodHistoryCover } from './PodHistoryCover';
import { StatusPill } from './StatusPill';

interface Props {
  item: PodMembership;
  onPress: () => void;
}

/** The soonest pod the member is going to: its photo, when and where, the
 * ticket and the way there. mWeb twin: PodHistoryNextCard. */
export function PodHistoryNextCard({ item, onPress }: Readonly<Props>) {
  const { t } = useTranslation();
  const pod = item.pod;
  const when = pod?.pod_date_time ?? '';
  const formatter = appFormatter();
  const { ticket } = useBookingFacts(pod?.id);
  const place = ticket?.venue_name || pod?.locality || pod?.zone_name || '';
  const destination = [ticket?.venue_name, ticket?.venue_address].filter(Boolean).join(', ');
  const days = when ? daysUntil(when) : 0;
  const soon =
    days === 1
      ? t('mweb.podHistory.tomorrow')
      : t('mweb.podHistory.inDays', { vars: { count: days } });
  const title = pod?.pod_title ?? t('mweb.podHistory.pod');
  const line = [when && `${formatter.formatPattern(when, 'EEE')}, ${formatTime(when)}`, place]
    .filter(Boolean)
    .join(' · ');

  return (
    <SurfaceCard padding={0} borderRadius={radii.xs} overflow="hidden" testID="pod-history-next">
      <YStack
        testID={`pod-history-card-${item.id}`}
        role="button"
        tabIndex={0}
        aria-label={[title, line].filter(Boolean).join(', ')}
        onPress={onPress}
        pressStyle={PRESS_STYLE.row}
      >
        <PodHistoryCover uri={coverImageUrl(pod?.pod_images_and_videos)}>
          <StatusPill onPhoto label={days <= 0 ? t('mweb.podHistory.today') : soon} />
        </PodHistoryCover>
        <XStack gap={spacing.md} alignItems="center" padding={spacing.card} paddingBottom={0}>
          {when ? (
            <DateBlock
              day={formatter.formatPattern(when, 'dd')}
              month={formatter.formatPattern(when, 'MMM')}
            />
          ) : null}
          <YStack flex={1} minWidth={0}>
            <Text fontSize={17} fontWeight="700" color="$color">
              {title}
            </Text>
            <Text fontSize={14} color="$muted">
              {line}
            </Text>
          </YStack>
        </XStack>
      </YStack>
      <YStack
        borderTopWidth={1}
        borderStyle="dashed"
        borderColor="$borderColor"
        margin={spacing.lg}
      />
      <XStack gap={spacing.md} paddingHorizontal={spacing.card} paddingBottom={spacing.card}>
        <NextCardButton
          primary
          testID="pod-history-view-ticket"
          icon="confirmation-number"
          label={t('mweb.podHistory.viewTicket')}
          onPress={onPress}
        />
        {destination ? (
          <NextCardButton
            testID="pod-history-directions"
            icon="directions"
            label={t('mweb.liveRoles.directions')}
            onPress={() => fireAndForget(Linking.openURL(mapDirectionsUrl(destination)))}
          />
        ) : null}
      </XStack>
    </SurfaceCard>
  );
}
