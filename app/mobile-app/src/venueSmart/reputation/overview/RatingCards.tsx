import { Text, XStack, YStack } from 'tamagui';

import { SurfaceCard } from '@/components/SurfaceCard';
import { VenueGoogleState } from '@/generated/graphql/graphql';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useTranslation } from '@/hooks/useTranslation';

import { HelpLine } from '../parts';
import type { ReputationDashboard } from '../useReputation';

/** Google's own figures are worth showing only while the link to Google works or last worked. */
const GOOGLE_SHOWN: ReadonlySet<VenueGoogleState> = new Set([
  VenueGoogleState.Connected,
  VenueGoogleState.SyncFailed,
]);

/** One rating: its name, the average out of 5 and how many people it comes from. */
function RatingCard({
  title,
  value,
  lines,
  testID,
}: Readonly<{ title: string; value: string | null; lines: string[]; testID: string }>) {
  const { t } = useTranslation();
  return (
    <SurfaceCard testID={testID} flexGrow={1} flexBasis={160} gap={4}>
      <Text role="heading" fontSize={14} fontWeight="600" color="$muted">
        {title}
      </Text>
      {value ? (
        <Text fontSize={28} fontWeight="800" color="$color">
          {t('venueReputation.common.outOf', { vars: { value } })}
        </Text>
      ) : null}
      {lines.map((line) => (
        <HelpLine key={line} text={line} />
      ))}
    </SurfaceCard>
  );
}

/** The Duncit rating and the Google rating as two cards, never added together. */
export function RatingCards({ data }: Readonly<{ data: ReputationDashboard }>) {
  const { t } = useTranslation();
  const fmt = useDateFormat();
  const { feedback, google } = data;
  const hasDuncit = feedback.count > 0;
  const googleRating = GOOGLE_SHOWN.has(google.state) ? google.google_rating : null;
  const googleLines =
    googleRating != null
      ? [
          t('venueReputation.overview.googleCount', {
            vars: { count: google.google_review_count ?? 0 },
          }),
          ...(google.metrics_at
            ? [
                t('venueReputation.overview.metricsAt', {
                  vars: { date: fmt.formatDate(google.metrics_at) },
                }),
              ]
            : []),
        ]
      : [t('venueReputation.overview.googleHidden')];

  return (
    <YStack gap={8}>
      <XStack flexWrap="wrap" gap={8}>
        <RatingCard
          testID="reputation-duncit-rating"
          title={t('venueReputation.overview.duncitRating')}
          value={hasDuncit ? feedback.average.toFixed(1) : null}
          lines={[
            hasDuncit
              ? t('venueReputation.overview.duncitCount', { vars: { count: feedback.count } })
              : t('venueReputation.overview.duncitNone'),
          ]}
        />
        <RatingCard
          testID="reputation-google-rating"
          title={t('venueReputation.overview.googleRating')}
          value={googleRating == null ? null : googleRating.toFixed(1)}
          lines={googleLines}
        />
      </XStack>
      <HelpLine text={t('venueReputation.overview.separate')} />
    </YStack>
  );
}
