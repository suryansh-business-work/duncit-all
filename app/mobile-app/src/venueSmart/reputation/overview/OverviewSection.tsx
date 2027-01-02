import { useState } from 'react';
import { XStack, YStack } from 'tamagui';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { StatementChoice } from '@/components/wallet/StatementDialog/StatementChoice';
import { useTranslation } from '@/hooks/useTranslation';

import { LoadStates } from '../../devices/LoadStates';
import { Figure } from '../../insights/Figure';
import { useVenueSmartFlags } from '../../shared/useVenueSmartFlags';
import { HelpLine, SectionCard } from '../parts';
import { useReputationDashboard, type ReputationDashboard } from '../useReputation';
import { FeedbackBreakdown } from './FeedbackBreakdown';
import { ImproveIdeas } from './ImproveIdeas';
import { RatingCards } from './RatingCards';

const PERIODS = ['7', '30', '90'] as const;
type Period = (typeof PERIODS)[number];

/** Review QR scans and what people opened from them, then the complaints by state. */
function Counters({ data }: Readonly<{ data: ReputationDashboard }>) {
  const { t } = useTranslation();
  const { links } = data;
  const { complaints } = data.feedback;
  return (
    <>
      <SectionCard title={t('venueReputation.overview.scans')} testID="reputation-links">
        <XStack flexWrap="wrap" gap={8}>
          <Figure
            plain
            centered
            testID="reputation-scans"
            label={t('venueReputation.overview.scans')}
            value={links.scans}
          />
          <Figure
            plain
            centered
            testID="reputation-google-clicks"
            label={t('venueReputation.overview.googleClicks')}
            value={links.google_clicks}
          />
          <Figure
            plain
            centered
            testID="reputation-feedback-clicks"
            label={t('venueReputation.overview.feedbackClicks')}
            value={links.feedback_clicks}
          />
        </XStack>
        <HelpLine text={t('venueReputation.overview.googleClicksHint')} />
      </SectionCard>
      <SectionCard
        title={t('venueReputation.overview.complaintsOpen')}
        testID="reputation-complaints"
      >
        <XStack flexWrap="wrap" gap={8}>
          <Figure
            plain
            centered
            testID="reputation-complaints-open"
            label={t('venueReputation.overview.complaintsOpen')}
            value={complaints.open}
          />
          <Figure
            plain
            centered
            testID="reputation-complaints-in-progress"
            label={t('venueReputation.overview.complaintsInProgress')}
            value={complaints.in_progress}
          />
          <Figure
            plain
            centered
            testID="reputation-complaints-resolved"
            label={t('venueReputation.overview.complaintsResolved')}
            value={complaints.resolved}
          />
        </XStack>
      </SectionCard>
    </>
  );
}

/**
 * Overview over the last 7, 30 or 90 days: the Duncit and Google ratings
 * apart, the review QR counters, complaints, how the Duncit feedback breaks
 * down and, while AI is on, improvement ideas.
 */
export function OverviewSection({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useTranslation();
  const isOn = useVenueSmartFlags();
  const [period, setPeriod] = useState<Period>('30');
  const dashboard = useReputationDashboard(venueId, Number(period));
  const data = dashboard.data;
  const aiOn = isOn(VENUE_SMART_FLAGS.REPUTATION_AI) && data?.settings.ai_enabled === true;

  return (
    <YStack gap={16}>
      <StatementChoice<Period>
        testID="reputation-period"
        label={t('venueReputation.period.label')}
        options={PERIODS.map((days) => ({
          value: days,
          label: t(`venueReputation.period.days${days}`),
        }))}
        value={period}
        onChange={setPeriod}
      />
      <LoadStates state={dashboard} testID="reputation-overview">
        {data ? (
          <YStack gap={16}>
            <RatingCards data={data} />
            <Counters data={data} />
            <FeedbackBreakdown feedback={data.feedback} />
            {aiOn ? <ImproveIdeas venueId={venueId} saved={data.ai_insight ?? null} /> : null}
          </YStack>
        ) : null}
      </LoadStates>
    </YStack>
  );
}
