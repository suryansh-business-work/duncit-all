import { Text, YStack } from 'tamagui';

import { useMe } from '@/hooks/useMe';
import { StudioTabScreen } from '@studio/components/StudioTabScreen';
import { GigDashboardBody } from '@studio/dashboard/GigDashboardBody';
import { StudioDashboardBody } from '@studio/dashboard/StudioDashboardBody';
import { VenueDashboardBody } from '@studio/dashboard/VenueDashboardBody';
import { useStudioCopy } from '@studio/i18n/useStudioCopy';
import { currentStudio } from '@studio/variant/currentStudio';
import type { StudioVariant } from '@studio/variant/studioVariants';

/** The body under the greeting: Venue Studio follows its picked venue; Gig Jobs has no studio. */
function DashboardBody({ studio }: Readonly<{ studio: StudioVariant }>) {
  if (studio.id === 'gig' || !studio.mode) return <GigDashboardBody studio={studio} />;
  if (studio.id === 'venue') return <VenueDashboardBody studio={studio} mode={studio.mode} />;
  return <StudioDashboardBody studio={studio} studioId={studio.id} mode={studio.mode} />;
}

/**
 * A studio app's home: a short greeting with one line on what the page shows,
 * then the studio's earnings, figures and everyday actions (Gig Jobs: its
 * ways in).
 */
export function DashboardScreen() {
  const { t } = useStudioCopy();
  const firstName = useMe().data?.me?.first_name?.trim();
  const studio = currentStudio();
  return (
    <StudioTabScreen testID="studio-dashboard-screen">
      <YStack gap={4}>
        <Text
          testID="studio-dashboard-greeting"
          role="heading"
          fontSize={24}
          fontWeight="700"
          color="$color"
        >
          {firstName
            ? t('studioApp.dashboard.greeting', { vars: { name: firstName } })
            : t('studioApp.dashboard.greetingNoName')}
        </Text>
        {studio.mode ? (
          <Text testID="studio-dashboard-lead" fontSize={14} color="$muted">
            {t('studioApp.dashboard.lead')}
          </Text>
        ) : null}
      </YStack>
      <DashboardBody studio={studio} />
    </StudioTabScreen>
  );
}
