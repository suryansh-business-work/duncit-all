import { MaterialIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text, XStack, YStack } from 'tamagui';
import { radii, spacing } from '@duncit/auth-tokens';
import { LIVE_DESK_REFRESH_MS, venueTableStatusKey } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { VenueTableStatus } from '@/generated/graphql/graphql';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

import { useLiveRefresh } from '../orders/useOrdersBoard';
import { StatusCounts } from '../tables/StatusCounts';
import { STATUS_TONE, type FloorTable } from '../tables/tableModel';
import { useVenueTables } from '../tables/useVenueTables';
import { DeskCard } from './DeskCard';
import { problemState } from './deskState';

/** One table as a box topped by its status colour; a screen reader hears the status in words. */
function TableBox({ table }: Readonly<{ table: FloorTable }>) {
  const { t } = useTranslation();
  return (
    <YStack
      testID={`live-desk-table-${table.id}`}
      accessible
      aria-label={`${table.label}, ${t(venueTableStatusKey(table.status))}`}
      flexGrow={1}
      flexBasis="22%"
      paddingHorizontal={spacing.sm}
      paddingVertical={spacing.md}
      alignItems="center"
      borderRadius={radii.md}
      backgroundColor="$soft"
      borderTopWidth={4}
      borderTopColor={STATUS_TONE[table.status]}
    >
      <Text fontSize={14} fontWeight="700" color="$color">
        {table.label}
      </Text>
    </YStack>
  );
}

function Floor({ tables }: Readonly<{ tables: readonly FloorTable[] }>) {
  const { t } = useTranslation();
  if (tables.length === 0) {
    return (
      <Text testID="live-desk-tables-empty" fontSize={14} color="$muted">
        {t('venueSmartWebFloor.liveDesk.occupancy.empty')}
      </Text>
    );
  }
  return (
    <YStack gap={12}>
      <XStack gap={8} flexWrap="wrap">
        {tables.map((table) => (
          <TableBox key={table.id} table={table} />
        ))}
      </XStack>
      <StatusCounts tables={tables} />
    </YStack>
  );
}

/** Every table in its status colour and how many are in use; `withQr` leads to where each table's QR is. */
export function TablesCard({ venueId, withQr }: Readonly<{ venueId: string; withQr: boolean }>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { color } = useThemeColors();
  const { data, problem, reload } = useVenueTables(venueId);
  useLiveRefresh(reload, LIVE_DESK_REFRESH_MS);
  const tables = data?.tables ?? [];
  const used = tables.filter((table) => table.status === VenueTableStatus.InUse).length;
  return (
    <DeskCard
      title={t('venueSmartWebFloor.liveDesk.kpi.tables')}
      testID="live-desk-tables"
      state={problemState(data, problem, reload)}
      aside={
        tables.length > 0 ? (
          <Text testID="live-desk-tables-used" fontSize={20} fontWeight="800" color="$color">
            {t('venueSmartWebFloor.liveDesk.kpi.tablesOf', {
              vars: { used, total: tables.length },
            })}
          </Text>
        ) : null
      }
    >
      <Floor tables={tables} />
      {withQr ? (
        <DuncitButton
          testID="live-desk-table-qr"
          label={t('venueSmartWebFloor.liveDesk.occupancy.qr')}
          variant="soft"
          tone="neutral"
          icon={<MaterialIcons name="qr-code-2" size={18} color={color} />}
          fullWidth
          onPress={() => navigation.navigate('VenueSmartFloor')}
        />
      ) : null}
    </DeskCard>
  );
}
