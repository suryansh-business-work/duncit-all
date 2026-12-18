import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { usePublicFinance } from '@/hooks/usePublicFinance';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

import { money } from '../pos/money';
import type { TableDetail } from './useTableDetail';

/** The bill open at the table, with View order to the counter's bill screen; a calm line when there is none. */
export function TableOpenOrder({ order }: Readonly<{ order: TableDetail['open_order'] }>) {
  const { t } = useTranslation();
  const { currency } = usePublicFinance();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  return (
    <SurfaceCard testID="table-order" gap={8}>
      <Text role="heading" fontSize={16} fontWeight="700" color="$color">
        {t('venueSmartFloor.order.heading')}
      </Text>
      {order ? (
        <>
          <Text testID="table-order-no" fontSize={18} fontWeight="700" color="$color">
            {order.order_no}
          </Text>
          <Text testID="table-order-line" fontSize={14} color="$muted">
            {t('venueSmartFloor.order.line', {
              vars: {
                status: t(`venueSmartPos.status.${order.status}`),
                total: money(order.total_paise, currency),
              },
            })}
          </Text>
          <DuncitButton
            testID="table-order-view"
            label={t('venueSmartFloor.order.view')}
            accessibilityLabel={t('venueSmartFloor.order.viewLabel', {
              vars: { order: order.order_no },
            })}
            fullWidth
            onPress={() => navigation.navigate('VenueSmartPosBill', { orderId: order.id })}
          />
        </>
      ) : (
        <Text testID="table-order-none" fontSize={14} color="$muted">
          {t('venueSmartFloor.order.none')}
        </Text>
      )}
    </SurfaceCard>
  );
}
