import { useState } from 'react';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { EmptyState } from '@/components/EmptyState';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

import { useVenueSmartFlags } from '../../shared/useVenueSmartFlags';
import { VenueSmartGate } from '../../shared/VenueSmartGate';
import { cartCount, cartPreview, toLineInputs } from '../cart';
import { CartList } from '../CartList';
import { DishSheet } from '../DishSheet';
import { MenuPicker } from '../MenuPicker';
import { money } from '../money';
import { PosPage } from '../PosPage';
import { PosSpinner } from '../PosStates';
import { RingUpLayout } from '../RingUpLayout';
import { useRingUp } from '../useRingUp';
import type { PosMenu } from './offlineBox';
import { OfflineCashDialog } from './OfflineCashDialog';
import { useOfflineBox } from './offlineStore';

type Params = RootStackParamList['VenueSmartPosOfflineSale'];

/** Tap dishes from the menu kept on the phone, then take cash. The total is the phone's; the server prices it again on sync. */
function OfflineRinging({
  venueId,
  params,
  menu,
}: Readonly<{ venueId: string; params: Params; menu: PosMenu }>) {
  const { t } = useTranslation();
  const { cart, dish, closeDish, counts, pick } = useRingUp();
  const [paying, setPaying] = useState(false);
  const count = cartCount(cart.lines);
  const total = cartPreview(cart.lines, menu).total_paise;
  return (
    <>
      <RingUpLayout
        menu={<MenuPicker dishes={menu.dishes} counts={counts} onPick={pick} />}
        cart={<CartList lines={cart.lines} onQty={cart.setQty} sentCount={0} />}
        empty={count === 0}
        footer={
          <DuncitButton
            testID="pos-offline-take-cash"
            label={t('venueSmartPos.offline.takeCash', {
              vars: { count, total: money(total, menu.currency_symbol) },
            })}
            size="lg"
            fullWidth
            disabled={count === 0}
            onPress={() => setPaying(true)}
          />
        }
      />
      <DishSheet dish={dish} onClose={closeDish} onAdd={cart.add} />
      {paying ? (
        <OfflineCashDialog
          venueId={venueId}
          registerId={params.registerId}
          type={params.type}
          lines={toLineInputs(cart.lines)}
          amount={total}
          onClose={() => setPaying(false)}
        />
      ) : null}
    </>
  );
}

/** The till's menu kept on this phone, or why there is none to ring from. */
function OfflineSaleBody({ venueId, params }: Readonly<{ venueId: string; params: Params }>) {
  const { t } = useTranslation();
  const { box, loaded, failed } = useOfflineBox(venueId, true);
  if (failed) {
    return (
      <EmptyState
        testID="pos-offline-sale-failed"
        icon="error-outline"
        title={t('venueSmartPos.offline.readFailed')}
        hint={t('venueSmartPos.offline.readFailedHint')}
      />
    );
  }
  if (!loaded) return <PosSpinner testID="pos-offline-sale-loading" />;
  if (box.till?.register_id !== params.registerId) {
    return (
      <EmptyState
        testID="pos-offline-no-menu"
        icon="cloud-off"
        title={t('venueSmartPos.offline.noMenu')}
        hint={t('venueSmartPos.offline.noMenuHint')}
      />
    );
  }
  return <OfflineRinging venueId={venueId} params={params} menu={box.till.menu} />;
}

/** Venue Smart POS: a cash sale rung up while the register has no internet. */
export function PosOfflineSaleScreen() {
  const { t } = useTranslation();
  const isOn = useVenueSmartFlags();
  const { params } = useRoute<RouteProp<RootStackParamList, 'VenueSmartPosOfflineSale'>>();
  return (
    <PosPage
      title={t('venueSmartPos.offline.saleTitle')}
      testID="venue-smart-pos-offline-sale-screen"
    >
      {(venueId) => (
        <VenueSmartGate on={isOn(VENUE_SMART_FLAGS.POS_OFFLINE)}>
          <OfflineSaleBody venueId={venueId} params={params} />
        </VenueSmartGate>
      )}
    </PosPage>
  );
}
