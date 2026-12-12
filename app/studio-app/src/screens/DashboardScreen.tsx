import { Text } from 'tamagui';

import { useMe } from '@/hooks/useMe';
import { StudioTabScreen } from '@studio/components/StudioTabScreen';
import { GigDashboardBody } from '@studio/dashboard/GigDashboardBody';
import { StudioDashboardBody } from '@studio/dashboard/StudioDashboardBody';
import { useStudioCopy } from '@studio/i18n/useStudioCopy';
import { currentStudio } from '@studio/variant/currentStudio';

/**
 * A studio app's home: a short, calm read of the partner's studio, greeted by
 * name. A studio (venue, host, club, brand) shows what is waiting, the
 * everyday actions and its figures; Gig Jobs shows its three ways in.
 */
export function DashboardScreen() {
  const { t } = useStudioCopy();
  const firstName = useMe().data?.me?.first_name?.trim();
  const studio = currentStudio();
  return (
    <StudioTabScreen testID="studio-dashboard-screen">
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
        <StudioDashboardBody studio={studio} mode={studio.mode} />
      ) : (
        <GigDashboardBody studio={studio} />
      )}
    </StudioTabScreen>
  );
}
