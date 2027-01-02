import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';
import { venueTableCameraSaysOccupied, venueTableTimeInStatus } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

import { useMinuteNow } from '../shared/useMinuteNow';
import { StatusBadge } from './StatusBadge';
import type { TableDetail } from './useTableDetail';

interface Props {
  table: TableDetail;
  /** Table monitoring is on, so a camera-set status says so. */
  monitoringOn: boolean;
  onEdit: () => void;
}

/** The table's name and status, its seats and place, how long it has been so, and Edit. */
export function TableSummary({ table, monitoringOn, onEdit }: Readonly<Props>) {
  const { t } = useTranslation();
  const { accent } = useThemeColors();
  const now = useMinuteNow();
  const since = venueTableTimeInStatus(table.status_changed_at, now);
  const place = [
    t('venueSmartFloor.tables.seats', { vars: { count: table.seats } }),
    table.area,
    table.floor,
  ]
    .filter(Boolean)
    .join(' · ');
  const camera = venueTableCameraSaysOccupied(table, monitoringOn);
  const timing = [
    t(since.key, { vars: since.vars }),
    camera ? t('venueSmartFloor.tables.cameraSays') : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <SurfaceCard gap={8}>
      <XStack alignItems="center" justifyContent="space-between" gap={12}>
        <Text
          testID="table-label"
          flex={1}
          fontSize={28}
          fontWeight="700"
          color="$color"
          numberOfLines={1}
        >
          {table.label}
        </Text>
        <StatusBadge status={table.status} testID="table-summary-status" />
      </XStack>
      <Text fontSize={14} color="$muted">
        {place}
      </Text>
      <Text testID="table-timing" fontSize={14} color="$muted">
        {timing}
      </Text>
      <DuncitButton
        testID="table-edit"
        label={t('venueSmartFloor.detail.edit')}
        variant="soft"
        fullWidth
        icon={<MaterialIcons name="edit" size={18} color={accent} />}
        onPress={onEdit}
      />
    </SurfaceCard>
  );
}
