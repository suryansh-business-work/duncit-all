import { useCallback, useState } from 'react';
import { FlatList, RefreshControl } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Text, YStack, useTheme } from 'tamagui';
import { isJobRunning } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { StateView } from '@/components/StateView';
import { MOBILE } from '@/constants/design';
import { useBackgroundJobs } from '@/features/background-jobs/useBackgroundJobs';
import { useTranslation } from '@/hooks/useTranslation';
import { AuthAlert } from '@/screens/auth/AuthAlert';
import { errorMessage } from '@/utils/errors';
import { BackgroundJobRow } from './BackgroundJobRow';

/**
 * Background tasks (the portal header's drawer): every bulk delete, re-score,
 * bulk email check and lead discovery this person started, running ones first,
 * with Stop, Remove from list and Clear finished.
 */
export function BackgroundJobsScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { jobs, refresh, cancel, dismiss, clearFinished } = useBackgroundJobs();
  const [error, setError] = useState<string | null>(null);
  const [pulling, setPulling] = useState(false);

  /** Run one action and say what went wrong; the list itself is re-read by the action. */
  const run = useCallback(
    async (action: () => Promise<void>) => {
      setError(null);
      try {
        await action();
      } catch (err) {
        setError(errorMessage(err, t('crmApp.common.saveFailed')));
      }
    },
    [t],
  );
  const pull = async () => {
    setPulling(true);
    await run(refresh);
    setPulling(false);
  };
  useFocusEffect(
    useCallback(() => {
      run(refresh).catch(() => undefined);
    }, [run, refresh]),
  );

  return (
    <FlatList
      data={jobs}
      keyExtractor={(job) => job.id}
      contentContainerStyle={{ padding: MOBILE.gutter, gap: 12 }}
      refreshControl={
        <RefreshControl refreshing={pulling} onRefresh={pull} tintColor={theme.accentText?.val} />
      }
      ListHeaderComponent={
        <YStack gap="$2">
          <Text color="$muted">{t('crmApp.jobs.intro')}</Text>
          {error ? <AuthAlert message={error} testID="background-jobs-error" /> : null}
        </YStack>
      }
      renderItem={({ item }) => (
        <BackgroundJobRow
          job={item}
          onCancel={(id) => run(() => cancel(id))}
          onDismiss={(id) => run(() => dismiss(id))}
        />
      )}
      ListEmptyComponent={<StateView empty={t('shell.jobs.empty')} emptyIcon="task-alt" />}
      ListFooterComponent={
        jobs.some((job) => !isJobRunning(job)) ? (
          <DuncitButton
            label={t('shell.jobs.clearFinished')}
            onPress={() => run(clearFinished)}
            variant="outline"
            fullWidth
            testID="background-jobs-clear"
          />
        ) : null
      }
    />
  );
}
