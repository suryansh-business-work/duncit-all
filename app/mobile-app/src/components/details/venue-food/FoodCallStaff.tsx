import { Text, YStack } from 'tamagui';

import { NoticeCard } from '@/components/attendance/NoticeCard';
import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useCallVenueStaff } from '@/hooks/useCallVenueStaff';
import { useTranslation } from '@/hooks/useTranslation';

/**
 * "Call a staff member" for a guest who scanned a table's own QR. Nothing
 * shows unless the server says this table takes calls.
 * Tamagui twin of mWeb's food/FoodCallStaff.
 */
export function FoodCallStaff({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useTranslation();
  const { table, outcome, calling, call } = useCallVenueStaff(venueId);
  if (!table) return null;

  return (
    <SurfaceCard testID="venue-food-call-staff" gap={8}>
      <Text fontSize={13} color="$muted">
        {t('mweb.venueFood.callStaff.atTable', { vars: { table: table.table_label } })}
      </Text>
      <DuncitButton
        testID="venue-food-call-staff-button"
        label={t('mweb.venueFood.callStaff.action')}
        fullWidth
        loading={calling}
        onPress={call}
      />
      {outcome ? (
        <YStack role={outcome.ok ? 'status' : 'alert'}>
          <NoticeCard
            testID="venue-food-call-staff-result"
            tone={outcome.ok ? 'success' : 'warning'}
            title={t(outcome.key)}
          />
        </YStack>
      ) : null}
    </SurfaceCard>
  );
}
