import { Text, XStack, YStack } from 'tamagui';

import { useTranslation } from '@/hooks/useTranslation';

import { HelpLine, SectionCard } from '../parts';
import type { ReputationDashboard } from '../useReputation';

type Feedback = ReputationDashboard['feedback'];

/** One labelled bar: its name and figure, over its share of the largest. */
function Bar({
  label,
  share,
  figure,
  testID,
}: Readonly<{ label: string; share: number; figure: string; testID: string }>) {
  return (
    <YStack testID={testID} aria-label={`${label}: ${figure}`} gap={4}>
      <XStack justifyContent="space-between" gap={8}>
        <Text flexShrink={1} fontSize={13} color="$color">
          {label}
        </Text>
        <Text fontSize={13} color="$muted">
          {figure}
        </Text>
      </XStack>
      <YStack height={6} borderRadius={999} backgroundColor="$soft" overflow="hidden">
        <YStack width={`${Math.round(share * 100)}%`} height={6} backgroundColor="$primary" />
      </YStack>
    </YStack>
  );
}

/** How many gave each number of stars, five first. */
function Distribution({ feedback }: Readonly<{ feedback: Feedback }>) {
  const { t } = useTranslation();
  const rows = [...feedback.distribution].sort((a, b) => b.stars - a.stars);
  const most = Math.max(1, ...rows.map((row) => row.count));
  return (
    <SectionCard
      title={t('venueReputation.overview.distribution')}
      testID="reputation-distribution"
    >
      {rows.map((row) => (
        <Bar
          key={row.stars}
          testID={`reputation-stars-${row.stars}`}
          label={t('venueReputation.common.stars', { vars: { count: row.stars } })}
          share={row.count / most}
          figure={String(row.count)}
        />
      ))}
    </SectionCard>
  );
}

/**
 * The Duncit feedback of the period broken down: stars, each category's
 * average, how people felt and the categories that need attention.
 */
export function FeedbackBreakdown({ feedback }: Readonly<{ feedback: Feedback }>) {
  const { t } = useTranslation();
  if (feedback.count === 0) {
    return (
      <HelpLine testID="reputation-overview-empty" text={t('venueReputation.overview.empty')} />
    );
  }
  const { sentiment } = feedback;
  const felt = [
    ['positive', sentiment.positive_pct],
    ['neutral', sentiment.neutral_pct],
    ['negative', sentiment.negative_pct],
  ] as const;
  return (
    <YStack gap={16}>
      <Distribution feedback={feedback} />
      <SectionCard title={t('venueReputation.overview.categories')} testID="reputation-categories">
        {feedback.categories.map((row) => (
          <Bar
            key={row.category}
            testID={`reputation-category-${row.category}`}
            label={t(`venueReputation.categories.${row.category}`)}
            share={row.average / 5}
            figure={row.average.toFixed(1)}
          />
        ))}
      </SectionCard>
      <SectionCard title={t('venueReputation.overview.sentiment')} testID="reputation-sentiment">
        {felt.map(([key, pct]) => (
          <Bar
            key={key}
            testID={`reputation-sentiment-${key}`}
            label={t(`venueReputation.overview.${key}`)}
            share={pct / 100}
            figure={`${Math.round(pct)}%`}
          />
        ))}
      </SectionCard>
      <SectionCard title={t('venueReputation.overview.improve')} testID="reputation-improve">
        {feedback.improve_categories.length === 0 ? (
          <HelpLine text={t('venueReputation.overview.improveNone')} />
        ) : (
          feedback.improve_categories.map((category) => (
            <Text
              key={category}
              testID={`reputation-improve-${category}`}
              fontSize={14}
              color="$danger"
            >
              {t(`venueReputation.categories.${category}`)}
            </Text>
          ))
        )}
      </SectionCard>
    </YStack>
  );
}
