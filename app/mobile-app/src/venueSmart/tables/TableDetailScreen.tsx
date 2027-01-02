import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { VENUE_SMART_FLAGS } from '@duncit/utils';
import { spacing } from '@duncit/auth-tokens';

import { LoadErrorNotice } from '@/components/club-admin/LoadErrorNotice';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { StackScreen } from '@/components/StackScreen';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

import { useVenueSmartFlags } from '../shared/useVenueSmartFlags';
import { VenueSmartGate } from '../shared/VenueSmartGate';
import { FloorLoading } from './FloorLoading';
import { TableDetailBody } from './TableDetailBody';
import { useReloadOnReturn } from './useFloorQuery';
import { useTableDetail } from './useTableDetail';

/** The table page's content, or what stands in for it: switched off, failed or loading. */
function TableDetailContent({ id }: Readonly<{ id: string }>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const detail = useTableDetail(id, () => navigation.goBack());
  // Back from the bill: it may be paid or closed by now.
  useReloadOnReturn(detail.reload);
  if (detail.problem === 'off') return <VenueSmartGate on={false}>{null}</VenueSmartGate>;
  let body;
  if (detail.problem === 'failed') {
    body = (
      <LoadErrorNotice
        testID="table-failed"
        message={t('venueSmartFloor.detail.loadFailed')}
        retryLabel={t('venueSmartFloor.retry')}
        onRetry={() => fireAndForget(detail.reload())}
      />
    );
  } else if (detail.data) {
    body = <TableDetailBody table={detail.data} actions={detail} />;
  } else {
    body = <FloorLoading testID="table-loading" />;
  }
  return (
    <RefreshScrollView
      flex={1}
      contentContainerStyle={{ padding: 16, paddingHorizontal: spacing.screen, gap: 20 }}
    >
      {body}
    </RefreshScrollView>
  );
}

/** Venue Smart: one table — its status, name and seats, QR and recent history. */
export function TableDetailScreen() {
  const { t } = useTranslation();
  const isOn = useVenueSmartFlags();
  const { params } = useRoute<RouteProp<RootStackParamList, 'VenueSmartTable'>>();
  return (
    <StackScreen title={t('venueSmartFloor.detail.title')} testID="venue-smart-table-screen">
      <VenueSmartGate on={isOn(VENUE_SMART_FLAGS.TABLES)}>
        <TableDetailContent id={params.id} />
      </VenueSmartGate>
    </StackScreen>
  );
}
