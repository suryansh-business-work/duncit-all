import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { venueTableStatusKey, venueTableTimeInStatus } from '@duncit/utils';

import { SurfaceCard } from '@/components/SurfaceCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

import { StatusBadge } from './StatusBadge';
import { STATUS_TONE, type FloorTable } from './tableModel';

interface Props {
  table: FloorTable;
  /** The time now, in ms: how long the table has been in its status is counted to it. */
  now: number;
  /** A camera set it in use and table monitoring is on. */
  cameraSaysOccupied: boolean;
  onOpen: (id: string) => void;
}

/** One table on the floor: its name, seats, area, status and for how long; a tap opens it. */
export function TableCard({ table, now, cameraSaysOccupied, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  const { muted, primary } = useThemeColors();
  const status = t(venueTableStatusKey(table.status));
  const since = venueTableTimeInStatus(table.status_changed_at, now);
  const time = t(since.key, { vars: since.vars });
  return (
    <SurfaceCard
      testID={`table-card-${table.id}`}
      role="button"
      aria-label={t('venueSmartFloor.tables.open', { vars: { name: table.label, status, time } })}
      tabIndex={0}
      onPress={() => onOpen(table.id)}
      pressStyle={PRESS_STYLE.surface}
      width="47%"
      flexGrow={1}
      gap={8}
      borderTopWidth={6}
      borderTopColor={STATUS_TONE[table.status]}
    >
      <Text fontSize={20} fontWeight="700" color="$color" numberOfLines={1}>
        {table.label}
      </Text>
      <XStack alignItems="center" gap={4}>
        <MaterialIcons name="event-seat" size={16} color={muted} />
        <Text fontSize={13} color="$muted" numberOfLines={1} flexShrink={1}>
          {t('venueSmartFloor.tables.seats', { vars: { count: table.seats } })}
          {table.area ? ` · ${table.area}` : ''}
        </Text>
      </XStack>
      <StatusBadge status={table.status} testID={`table-card-status-${table.id}`} />
      <Text testID={`table-card-time-${table.id}`} fontSize={13} color="$muted">
        {time}
      </Text>
      {cameraSaysOccupied ? (
        <XStack testID={`table-card-camera-${table.id}`} alignItems="center" gap={4}>
          <MaterialIcons name="videocam" size={14} color={primary} />
          <Text flexShrink={1} fontSize={12} fontWeight="600" color="$primary">
            {t('venueSmartFloor.tables.cameraSays')}
          </Text>
        </XStack>
      ) : null}
    </SurfaceCard>
  );
}
