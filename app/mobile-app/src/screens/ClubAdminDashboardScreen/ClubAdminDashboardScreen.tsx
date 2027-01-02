import { useMemo, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Spinner, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import {
  DEFAULT_CLUB_ADMIN_RANGE,
  clubAdminRangeLabels,
  clubAdminRanges,
  type ClubAdminRange,
} from '@duncit/utils';

import { StackScreen } from '@/components/StackScreen';
import { LoadErrorNotice } from '@/components/club-admin/LoadErrorNotice';
import { CategoryTiles } from '@/components/club-admin/dashboard/CategoryTiles';
import { ClubBreakdown } from '@/components/club-admin/dashboard/ClubBreakdown';
import { KpiGroupsSection } from '@/components/club-admin/dashboard/KpiGroupsSection';
import { TrendCard } from '@/components/club-admin/dashboard/TrendCard';
import { ChipSelectField } from '@/components/create-pod';
import { useClubAdminDashboard } from '@/hooks/useClubAdminDashboard';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { RefreshScrollView } from '@/components/PullToRefresh';

/**
 * Club Admin Dashboard — the twin of mWeb's /clubs/dashboard (rule 27): the
 * range pills, the four KPI groups, the monthly trend, the per-club breakdown
 * and the category tiles, all from `clubAdminDashboard(from, to)`. Which
 * figures become tiles and how each is written is @duncit/utils' call.
 */
export function ClubAdminDashboardScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [range, setRange] = useState<ClubAdminRange>(DEFAULT_CLUB_ADMIN_RANGE);
  const { data, isLoading, hasError, refetch } = useClubAdminDashboard(range);
  const rangeOptions = useMemo(() => {
    const labels = clubAdminRangeLabels(t);
    return clubAdminRanges.map((option) => ({ value: option.value, label: labels[option.value] }));
  }, [t]);

  return (
    <StackScreen header title={t('mweb.meta.clubDashboard.title')} testID="club-dashboard-screen">
      <RefreshScrollView showsVerticalScrollIndicator={false}>
        <YStack gap={24} paddingVertical={16} paddingHorizontal={spacing.screen} paddingBottom={48}>
          <ChipSelectField
            label={t('clubAdmin.dashboard.range')}
            hideLabel
            options={rangeOptions}
            value={range}
            onChange={(next) => setRange(next as ClubAdminRange)}
            testID="club-dashboard-range"
          />
          {isLoading ? (
            <Spinner
              role="progressbar"
              aria-label={t('mweb.a11y.loading')}
              testID="club-dashboard-loading"
              color="$primary"
            />
          ) : null}
          {hasError ? <LoadErrorNotice testID="club-dashboard-error" onRetry={refetch} /> : null}
          <KpiGroupsSection kpis={data.kpis} />
          <TrendCard trend={data.trend} />
          <ClubBreakdown
            clubs={data.clubs}
            currency={data.kpis.currency_symbol}
            onOpen={(clubId) => navigation.navigate('ClubPods', { clubId })}
          />
          <CategoryTiles categories={data.categories} />
        </YStack>
      </RefreshScrollView>
    </StackScreen>
  );
}
