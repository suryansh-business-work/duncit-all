import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Spinner, Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import type { GigJob, GigViewer } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { GigJobView } from '@/components/gigs/GigJobView';
import { GigNote } from '@/components/gigs/GigNote';
import { useGigContext } from '@/components/gigs/useGigContext';
import { useGigJob } from '@/components/gigs/useGigJob';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { StackScreen } from '@/components/StackScreen';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

/**
 * One gig (mWeb /gigs/:id): what it is, what this viewer can do, the poster's
 * contact (shown once shared, or on "View contact"), and — for the poster —
 * who is interested.
 * mWeb twin: @duncit/gig-jobs GigJobDetail.
 */
export function GigJobDetailScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { id } = useRoute<RouteProp<RootStackParamList, 'GigJobDetail'>>().params;
  const context = useGigContext();
  const viewer: GigViewer | null = context.viewer;
  const gig = useGigJob(id);
  const job: GigJob | null = gig.job;

  let body;
  if (job) {
    body = <GigJobView key={job.id} job={job} viewer={viewer} onChanged={gig.replace} />;
  } else {
    let state;
    if (gig.failed) {
      state = (
        <YStack gap={8}>
          <Text fontSize={13.5} color="$muted">
            {t('gigJobs.board.loadFailed')}
          </Text>
          <DuncitButton
            label={t('gigJobs.board.retry')}
            variant="outline"
            onPress={() => gig.refetch()}
          />
        </YStack>
      );
    } else if (gig.missing) {
      state = <GigNote text={t('gigJobs.detail.notFound')} testID="gig-not-found" />;
    } else {
      state = (
        <Spinner
          role="progressbar"
          aria-label={t('mweb.a11y.loading')}
          color="$primary"
          testID="gig-loading"
        />
      );
    }
    body = (
      <RefreshScrollView
        flex={1}
        contentContainerStyle={{ padding: 16, paddingHorizontal: spacing.screen }}
      >
        {state}
      </RefreshScrollView>
    );
  }

  return (
    <StackScreen
      title={job?.is_mine ? t('gigJobs.card.mine') : t('gigJobs.detail.title')}
      right={
        job?.is_mine ? (
          <DuncitButton
            label={t('gigJobs.detail.edit')}
            variant="ghost"
            size="sm"
            onPress={() => navigation.navigate('GigJobForm', { id: job.id })}
            testID="gig-edit"
          />
        ) : undefined
      }
      testID="gig-detail-screen"
    >
      {body}
    </StackScreen>
  );
}
