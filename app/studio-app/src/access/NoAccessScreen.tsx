import { useCallback, useRef } from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Spinner, Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { Reveal } from '@/animations/Reveal';
import { SurfaceCard } from '@/components/SurfaceCard';
import { IconDisc } from '@/studio/components/IconDisc';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { AuthScaffold } from '@/components/AuthScaffold';
import { DuncitButton } from '@/components/DuncitButton';
import { EarnMeetingActions } from '@/components/earn/EarnMeetingActions';
import { useMe } from '@/hooks/useMe';
import { formatDate, formatDateTime, formatTime } from '@/utils/date-format';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';
import type { StudioStackParamList } from '@studio/navigation/StudioStackParamList';
import { currentStudio } from '@studio/variant/currentStudio';

import { SignOutButton } from './AccessStateScreens';
import { ApplySteps } from './ApplySteps';
import { useRecheckStudioAccess } from './StudioAccessContext';
import { useApplication } from './useApplication';

/**
 * Signed in, but the account does not hold this studio: this app's own
 * onboarding and nothing else, on the sign-in screens' photo layout. Before
 * applying, what it takes and the one button into the Duncit app's survey for
 * this studio; afterwards, where the application stands. Coming back here looks
 * again, so an approval opens the studio straight away. The first focus is
 * skipped: the gate has only just looked.
 */
export function NoAccessScreen() {
  const { t } = useStudioCopy();
  const navigation = useNavigation<NativeStackNavigationProp<StudioStackParamList>>();
  const recheck = useRecheckStudioAccess();
  const studio = currentStudio();
  const { stage, meeting, reload } = useApplication(studio);
  const me = useMe().data?.me;
  const name = me?.full_name || me?.username;
  const returned = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (returned.current) recheck();
      returned.current = true;
    }, [recheck]),
  );

  const words = {
    loading: { title: t(studio.copy.noAccessTitle), body: undefined },
    open: { title: t(studio.copy.noAccessTitle), body: t(studio.copy.noAccessBody) },
    meeting: {
      title: t('studioApp.gate.meetingTitle'),
      body: t('studioApp.gate.meetingBody', {
        vars: { when: formatDateTime(meeting?.scheduled_at ?? meeting?.requested_at) },
      }),
    },
    review: { title: t('studioApp.gate.reviewTitle'), body: t('studioApp.gate.reviewBody') },
  }[stage];

  return (
    <AuthScaffold testID="studio-gate-no-access" title={words.title} subtitle={words.body}>
      {stage === 'loading' ? (
        <Spinner role="progressbar" aria-label={t('mweb.a11y.loading')} color="$primary" />
      ) : null}
      {stage === 'open' ? (
        <>
          <ApplySteps />
          <DuncitButton
            testID="studio-gate-apply"
            label={t('studioApp.gate.start')}
            size="lg"
            fullWidth
            onPress={() => navigation.navigate(studio.applyRoute)}
          />
        </>
      ) : null}
      {meeting ? (
        <Reveal enter={0}>
          <SurfaceCard testID="studio-gate-meeting" gap={spacing.lg}>
            <XStack alignItems="center" gap={spacing.lg}>
              <IconDisc name="event" />
              <YStack flex={1} gap={spacing.xs}>
                <Text fontSize={15} fontWeight="700" color="$color">
                  {formatDate(meeting.scheduled_at ?? meeting.requested_at)}
                </Text>
                <Text fontSize={13} color="$muted">
                  {formatTime(meeting.scheduled_at ?? meeting.requested_at)}
                </Text>
              </YStack>
            </XStack>
            <EarnMeetingActions
              kind={meeting.kind}
              rescheduleCount={meeting.reschedule_count}
              currentSlot={meeting.scheduled_at ?? meeting.requested_at}
              onChanged={reload}
              stacked
            />
          </SurfaceCard>
        </Reveal>
      ) : null}
      {stage === 'review' ? (
        <Reveal enter={0}>
          <SurfaceCard testID="studio-gate-review" alignItems="center" paddingVertical={spacing.xl}>
            <IconDisc name="hourglass-empty" size={72} />
          </SurfaceCard>
        </Reveal>
      ) : null}
      {stage === 'meeting' || stage === 'review' ? (
        <DuncitButton
          testID="studio-gate-check"
          label={t('studioApp.gate.checkAgain')}
          size="lg"
          fullWidth
          onPress={() => {
            recheck();
            reload();
          }}
        />
      ) : null}
      <SignOutButton />
      {name ? (
        // Opens the account page: a wrong name, or deleting the account.
        <Text
          testID="studio-gate-account"
          role="link"
          fontSize={14}
          fontWeight="700"
          color="$primary"
          textAlign="center"
          paddingVertical={12}
          pressStyle={PRESS_STYLE.inline}
          onPress={() => navigation.navigate('Account')}
        >
          {t('studioApp.gate.signedInAs', { vars: { name } })}
        </Text>
      ) : null}
    </AuthScaffold>
  );
}
