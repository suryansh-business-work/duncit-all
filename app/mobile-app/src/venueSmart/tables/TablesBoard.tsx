import { useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { LoadErrorNotice } from '@/components/club-admin/LoadErrorNotice';
import { DuncitButton } from '@/components/DuncitButton';
import { EmptyState } from '@/components/EmptyState';
import { useMyVenues } from '@/hooks/useMyVenues';
import { useThemeColors } from '@/hooks/useThemeColors';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

import { useVenueSmartFlags } from '../shared/useVenueSmartFlags';
import { VenuePickBar } from '../shared/VenuePick';
import { VenueSmartGate } from '../shared/VenueSmartGate';
import { FloorGrid } from './FloorGrid';
import { FloorLoading } from './FloorLoading';
import { StaffTasksSection } from './StaffTasksSection';
import { TableFormDialog } from './TableFormDialog';
import { useReloadOnReturn } from './useFloorQuery';
import { useVenueTables } from './useVenueTables';

/** The floor, or the state standing in for it: switched off, failed, loading or empty. */
function FloorBody({ venueId, onAdd }: Readonly<{ venueId: string; onAdd: () => void }>) {
  const { t } = useTranslation();
  const isOn = useVenueSmartFlags();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const plan = useVenueTables(venueId);
  useReloadOnReturn(plan.reload);
  if (plan.problem === 'off') return <VenueSmartGate on={false}>{null}</VenueSmartGate>;
  if (plan.problem === 'failed') {
    return (
      <LoadErrorNotice
        testID="tables-failed"
        message={t('venueSmartFloor.tables.loadFailed')}
        retryLabel={t('venueSmartFloor.retry')}
        onRetry={() => fireAndForget(plan.reload())}
      />
    );
  }
  if (!plan.data) return <FloorLoading testID="tables-loading" />;
  if (plan.data.tables.length === 0) {
    return (
      <EmptyState
        testID="tables-empty"
        icon="table-restaurant"
        title={t('venueSmartFloor.tables.emptyTitle')}
        hint={t('venueSmartFloor.tables.emptyHint')}
        actionLabel={t('venueSmartFloor.tables.add')}
        onAction={onAdd}
        actionTestID="tables-empty-add"
      />
    );
  }
  return (
    <>
      {isOn(VENUE_SMART_FLAGS.STAFF_TASKS) ? <StaffTasksSection venueId={venueId} /> : null}
      <FloorGrid
        plan={plan.data}
        monitoringOn={isOn(VENUE_SMART_FLAGS.TABLE_MONITORING)}
        onOpen={(id) => navigation.navigate('VenueSmartTable', { id })}
      />
    </>
  );
}

/**
 * The Tables tab's content for the venue picked at the top: its heading with
 * one big "Add table", then the floor. A saved table remounts the floor so it
 * reads the new plan.
 */
export function TablesBoard() {
  const { t } = useTranslation();
  const { onPrimary } = useThemeColors();
  const { venues, venue, venueId, selectVenue, isLoading } = useMyVenues();
  const [adding, setAdding] = useState(false);
  const [saves, setSaves] = useState(0);

  if (!venueId) {
    if (isLoading) return <FloorLoading testID="tables-venue-loading" />;
    return (
      <EmptyState
        testID="tables-no-venue"
        icon="store"
        title={t('venueSmartFloor.tables.noVenue')}
      />
    );
  }
  return (
    <>
      <VenuePickBar venues={venues} venue={venue} onSelect={selectVenue} />
      <XStack alignItems="center" justifyContent="space-between" gap={12}>
        <Text role="heading" fontSize={24} fontWeight="700" color="$color">
          {t('venueSmartFloor.tables.heading')}
        </Text>
        <DuncitButton
          testID="tables-add"
          label={t('venueSmartFloor.tables.add')}
          size="lg"
          icon={<MaterialIcons name="add" size={22} color={onPrimary} />}
          onPress={() => setAdding(true)}
        />
      </XStack>
      <FloorBody key={`${venueId}-${saves}`} venueId={venueId} onAdd={() => setAdding(true)} />
      <TableFormDialog
        open={adding}
        venueId={venueId}
        table={null}
        onClose={() => setAdding(false)}
        onSaved={() => {
          setAdding(false);
          setSaves((value) => value + 1);
        }}
      />
    </>
  );
}
