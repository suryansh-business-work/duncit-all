import { useEffect } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Spinner, Text, XStack, YStack, useTheme } from 'tamagui';
import { isJobRunning, overallPercent, type BackgroundJobNotice } from '@duncit/utils';

import { MOBILE, RADII } from '@/constants/design';
import { useJobsStore } from '@/features/background-jobs/jobsStore';
import { useBackgroundJobsSync } from '@/features/background-jobs/useBackgroundJobs';
import { useTranslation } from '@/hooks/useTranslation';
import { navigationRef } from '@/navigation/navigationRef';
import { useAuthStore } from '@/stores/auth.store';

/** Above the bottom tab bar (and the gesture area), so the bar never covers a tab. */
const BAR_BOTTOM = 88;
/** How long "12 rows deleted" stays up. */
const NOTICE_MS = 6000;

const NOTICE_LOOK = {
  error: { ink: 'danger', icon: 'error-outline' },
  warning: { ink: 'warning', icon: 'warning' },
  success: { ink: 'success', icon: 'check-circle' },
} as const;

const openJobs = () => {
  if (navigationRef.isReady()) navigationRef.navigate('BackgroundJobs');
};

/** How the last job ended, until it is tapped or its time is up. */
function Notice({ notice }: Readonly<{ notice: BackgroundJobNotice }>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { ink, icon } = NOTICE_LOOK[notice.tone];
  useEffect(() => {
    const timer = setTimeout(useJobsStore.getState().closeNotice, NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);
  return (
    <XStack
      role={notice.tone === 'error' ? 'alert' : 'status'}
      aria-live={notice.tone === 'error' ? 'assertive' : 'polite'}
      onPress={() => {
        useJobsStore.getState().closeNotice();
        openJobs();
      }}
      alignItems="center"
      gap="$2"
      minHeight={MOBILE.touch}
      padding="$3"
      borderRadius={RADII.md}
      borderWidth={1}
      borderColor={`$${ink}`}
      backgroundColor="$surface"
      testID="background-jobs-notice"
    >
      <MaterialIcons
        name={icon}
        size={MOBILE.iconSm}
        color={theme[ink]?.val}
        accessibilityElementsHidden
      />
      <Text flex={1}>{t(notice.key, { count: notice.count, vars: notice.vars })}</Text>
    </XStack>
  );
}

/** "1 background task running — 40% done": the portal header's ring as a pill. */
function Running({ count, percent }: Readonly<{ count: number; percent: number }>) {
  const { t } = useTranslation();
  const label = t('shell.jobs.indicatorRunning', { count, vars: { percent } });
  return (
    <XStack
      role="button"
      aria-label={label}
      onPress={openJobs}
      alignSelf="flex-start"
      alignItems="center"
      gap="$2"
      minHeight={MOBILE.touch}
      paddingHorizontal="$3"
      borderRadius={RADII.pill}
      borderWidth={1}
      borderColor="$info"
      backgroundColor="$surface"
      testID="background-jobs-running"
    >
      <Spinner color="$info" />
      <Text color="$info" fontWeight="700">
        {t('shell.jobs.percent', { vars: { percent } })}
      </Text>
    </XStack>
  );
}

/**
 * The person's background work, floating over every screen while signed in.
 * Mounted once, beside the navigator: it keeps the jobs read and opens the
 * Background tasks screen.
 */
export function BackgroundJobsBar() {
  const signedIn = useAuthStore((s) => s.status === 'signedIn');
  const jobs = useJobsStore((s) => s.jobs);
  const notice = useJobsStore((s) => s.notice);
  useBackgroundJobsSync(signedIn);
  const running = jobs.filter(isJobRunning);
  if (!signedIn || (running.length === 0 && !notice)) return null;
  return (
    <YStack
      position="absolute"
      left={MOBILE.gutter}
      right={MOBILE.gutter}
      bottom={BAR_BOTTOM}
      gap="$2"
      pointerEvents="box-none"
      testID="background-jobs-bar"
    >
      {notice ? <Notice notice={notice} /> : null}
      {running.length > 0 ? (
        <Running count={running.length} percent={overallPercent(running)} />
      ) : null}
    </YStack>
  );
}
