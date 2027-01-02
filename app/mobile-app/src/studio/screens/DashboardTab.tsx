import type { ReactNode } from 'react';
import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { Reveal } from '@/animations/Reveal';
import { useMe } from '@/hooks/useMe';
import { StudioDashboardBody } from '@/studio/dashboard/StudioDashboardBody';
import { VenueDashboardBody } from '@/studio/dashboard/VenueDashboardBody';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';
import type { StudioVariant } from '@/studio/variant/studioVariants';

/** The body under the greeting: Venue Studio follows its picked venue; an app with no studio brings its own. */
function DashboardBody({
  studio,
  children,
}: Readonly<{ studio: StudioVariant; children?: ReactNode }>) {
  if (studio.id === 'gig' || !studio.mode) return children;
  if (studio.id === 'venue') return <VenueDashboardBody studio={studio} mode={studio.mode} />;
  return <StudioDashboardBody studio={studio} studioId={studio.id} mode={studio.mode} />;
}

/**
 * A studio's home, the same in its own app and in the Duncit app: a short
 * greeting with one line on what the page shows, then the studio's earnings,
 * figures and everyday actions.
 */
export function DashboardTab({
  studio,
  children,
}: Readonly<{ studio: StudioVariant; children?: ReactNode }>) {
  const { t } = useStudioCopy();
  const firstName = useMe().data?.me?.first_name?.trim();
  return (
    <>
      <Reveal enter={0}>
        <YStack gap={spacing.sm}>
          <Text
            testID="studio-dashboard-greeting"
            role="heading"
            fontSize={26}
            lineHeight={34}
            fontWeight="700"
            color="$color"
          >
            {firstName
              ? t('studioApp.dashboard.greeting', { vars: { name: firstName } })
              : t('studioApp.dashboard.greetingNoName')}
          </Text>
          {studio.mode ? (
            <Text testID="studio-dashboard-lead" fontSize={15} lineHeight={22} color="$muted">
              {t('studioApp.dashboard.lead')}
            </Text>
          ) : null}
        </YStack>
      </Reveal>
      <DashboardBody studio={studio}>{children}</DashboardBody>
    </>
  );
}
