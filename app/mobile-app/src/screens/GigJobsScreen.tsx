import { useCallback, useMemo, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';
import {
  GIG_STUDIO_APP,
  canPostGigs,
  clubCityName,
  gigBoardFilter,
  type GigJobFilter,
  type StudioAppTarget,
} from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { GigFilters } from '@/components/gigs/GigFilters';
import { GigFreelancerBanner } from '@/components/gigs/GigFreelancerBanner';
import { GigList } from '@/components/gigs/GigList';
import { GigPostFab } from '@/components/gigs/GigPostFab';
import { useGigContext } from '@/components/gigs/useGigContext';
import { usePagedGigs } from '@/components/gigs/usePagedGigs';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { StackScreen } from '@/components/StackScreen';
import { StudioAppCard } from '@/components/StudioAppCard';
import { useLocations } from '@/hooks/useLocations';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { hitSlopFor } from '@/utils/hit-slop';

/** Gig Jobs advertises the Gig Jobs app (hidden inside it — see useStudioAppPromo). */
const GIG_APP_TARGET: StudioAppTarget = { studio: GIG_STUDIO_APP };

/**
 * Gig Jobs (mWeb /gigs): every open gig, newest first. Hosts, venue owners and
 * brand owners post; freelancers who joined from Earn with Duncit show
 * interest. mWeb twin: @duncit/gig-jobs GigBoard.
 */
export function GigJobsScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { categories, viewer } = useGigContext();
  const { selectedId, locations } = useLocations();
  const { color } = useThemeColors();
  // Null until the viewer touches a filter: the board follows the header's city, as the pods lists do.
  const [picked, setPicked] = useState<GigJobFilter | null>(null);
  const filter = useMemo(() => gigBoardFilter(picked, selectedId), [picked, selectedId]);
  const onFilter = useCallback((next: GigJobFilter) => setPicked(next), []);
  const board = usePagedGigs('BOARD', filter);
  const canPost = canPostGigs(viewer);
  const location = locations.find((item) => item.id === filter.location_id);
  const toProfile = () => navigation.navigate('FreelancerProfile');

  const actions = (
    <XStack alignItems="center" gap={4}>
      {canPost ? (
        <DuncitButton
          label={t('gigJobs.board.myPosts')}
          variant="ghost"
          size="sm"
          onPress={() => navigation.navigate('MyGigJobs')}
          testID="gig-my-posts"
        />
      ) : null}
      {viewer?.is_freelancer ? (
        <XStack
          hitSlop={hitSlopFor(40)}
          testID="gig-freelancer"
          role="button"
          tabIndex={0}
          aria-label={t('gigJobs.board.myProfile')}
          onPress={toProfile}
          width={40}
          height={40}
          alignItems="center"
          justifyContent="center"
          pressStyle={PRESS_STYLE.control}
        >
          <MaterialIcons name="badge" size={22} color={color} />
        </XStack>
      ) : null}
    </XStack>
  );

  return (
    <StackScreen
      title={t('gigJobs.board.title')}
      info={t('gigJobs.board.subtitle')}
      right={actions}
      testID="gig-jobs-screen"
    >
      <RefreshScrollView
        flex={1}
        // The room under the list keeps its last card clear of the floating button.
        contentContainerStyle={{
          padding: 16,
          paddingHorizontal: spacing.screen,
          gap: 16,
          paddingBottom: canPost ? 96 : 32,
        }}
      >
        <GigFilters categories={categories} value={filter} onChange={onFilter} />
        {viewer && !viewer.is_freelancer ? <GigFreelancerBanner onJoin={toProfile} /> : null}
        {board.total > 0 ? (
          <Text fontSize={16} fontWeight="700" color="$color" role="heading" testID="gig-count">
            {location
              ? t('gigJobs.board.openCountIn', {
                  count: board.total,
                  vars: { city: clubCityName(location) },
                })
              : t('gigJobs.board.openCount', { count: board.total })}
          </Text>
        ) : null}
        <YStack>
          <GigList
            rows={board.rows}
            total={board.total}
            loading={board.loading}
            failed={board.failed}
            emptyTitle={t('gigJobs.board.empty')}
            onRetry={() => board.retry()}
            onMore={board.more}
            onOpen={(id) => navigation.navigate('GigJobDetail', { id })}
          />
        </YStack>
        <StudioAppCard target={GIG_APP_TARGET} />
      </RefreshScrollView>
      {canPost ? <GigPostFab onPress={() => navigation.navigate('GigJobForm', {})} /> : null}
    </StackScreen>
  );
}
