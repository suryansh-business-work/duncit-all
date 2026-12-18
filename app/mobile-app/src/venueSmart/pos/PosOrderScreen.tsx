import { useCallback, useMemo } from 'react';
import { useRoute, type RouteProp } from '@react-navigation/native';

import { DuncitButton } from '@/components/DuncitButton';
import type { VsPosBillFragment, VsPosMenuQuery } from '@/generated/graphql/graphql';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

import { ApprovalDialog } from './ApprovalDialog';
import { BarcodeAdd } from './BarcodeAdd';
import { cartCount, cartFromBill, cartPreview, toLineInputs } from './cart';
import { CartList } from './CartList';
import { DishSheet } from './DishSheet';
import { MenuPicker } from './MenuPicker';
import { money } from './money';
import { VsPosCreateBillDocument, VsPosUpdateLinesDocument } from './mutations';
import { ErrorLine } from './PosBits';
import { usePosNav } from './posNav';
import { PosPage } from './PosPage';
import { PosStates } from './PosStates';
import { VsPosBillDocument, VsPosMenuDocument } from './queries';
import { RingUpLayout } from './RingUpLayout';
import { usePosLoad } from './usePosLoad';
import { usePosRequest } from './usePosRequest';
import { usePosWrite } from './usePosWrite';
import { useRingUp } from './useRingUp';

type Params = RootStackParamList['VenueSmartPosOrder'];
type Menu = VsPosMenuQuery['venuePosMenu'];

interface RingProps {
  venueId: string;
  params: Params;
  menu: Menu;
  /** The open bill more items go on; null for a new bill. */
  bill: VsPosBillFragment | null;
}

/** Tap dishes onto the bill, change quantities, then Review bill: the server prices it and the bill opens. */
function Ringing({ venueId, params, menu, bill }: Readonly<RingProps>) {
  const { t } = useTranslation();
  const navigation = usePosNav();
  const request = usePosRequest();
  const write = usePosWrite('saveBill');
  const { cart, dish, closeDish, counts, pick } = useRingUp(bill ? cartFromBill(bill) : []);

  const lines = toLineInputs(cart.lines);
  const save = () => {
    if (bill) {
      return write.run(
        `lines:${bill.id}:${bill.version}:${JSON.stringify(lines)}`,
        (opId, approval) =>
          request(VsPosUpdateLinesDocument, {
            input: {
              order_id: bill.id,
              client_op_id: opId,
              expected_version: bill.version,
              lines,
              approval,
            },
          }),
        () => navigation.goBack(),
      );
    }
    const table = params.tableId ?? null;
    return write.run(
      `create:${params.registerId}:${params.type}:${table}:${params.guests}:${JSON.stringify(lines)}`,
      (opId) =>
        request(VsPosCreateBillDocument, {
          input: {
            venue_id: venueId,
            register_id: params.registerId,
            client_op_id: opId,
            type: params.type,
            table_id: table,
            guests: params.guests,
            lines,
          },
        }),
      (data) => navigation.replace('VenueSmartPosBill', { orderId: data.createVenuePosOrder.id }),
    );
  };

  const count = cartCount(cart.lines);
  const total = money(cartPreview(cart.lines, menu).total_paise, menu.currency_symbol);
  const sentCount = bill ? bill.lines.filter((line) => line.sent && !line.voided).length : 0;
  return (
    <>
      <RingUpLayout
        menu={
          <>
            <BarcodeAdd
              venueId={venueId}
              registerId={params.registerId}
              dishes={menu.dishes}
              onPick={pick}
            />
            <MenuPicker dishes={menu.dishes} counts={counts} onPick={pick} />
          </>
        }
        cart={<CartList lines={cart.lines} onQty={cart.setQty} sentCount={sentCount} />}
        empty={count === 0 && sentCount === 0}
        footer={
          <>
            <ErrorLine testID="pos-order-error" message={write.error} />
            <DuncitButton
              testID="pos-order-review"
              label={t('venueSmartPos.order.review', { vars: { count, total } })}
              size="lg"
              fullWidth
              disabled={!bill && count === 0}
              loading={write.busy !== null}
              onPress={() => fireAndForget(save())}
            />
          </>
        }
      />
      <DishSheet dish={dish} onClose={closeDish} onAdd={cart.add} />
      <ApprovalDialog venueId={venueId} write={write} />
    </>
  );
}

/** The menu, and the open bill too when adding to one. */
function OrderBody({ venueId, params }: Readonly<{ venueId: string; params: Params }>) {
  const request = usePosRequest();
  const { orderId } = params;
  const menuFetcher = useCallback(
    async () => (await request(VsPosMenuDocument, { venue_id: venueId })).venuePosMenu,
    [request, venueId],
  );
  const billFetcher = useMemo(
    () =>
      orderId
        ? async () => (await request(VsPosBillDocument, { id: orderId })).venuePosOrder
        : null,
    [request, orderId],
  );
  const menu = usePosLoad(menuFetcher, 'menu');
  const bill = usePosLoad(billFetcher, 'orderBill');
  return (
    <PosStates load={menu} testID="pos-menu">
      {(data) =>
        orderId ? (
          <PosStates load={bill} testID="pos-order-bill">
            {(open) => <Ringing venueId={venueId} params={params} menu={data} bill={open} />}
          </PosStates>
        ) : (
          <Ringing venueId={venueId} params={params} menu={data} bill={null} />
        )
      }
    </PosStates>
  );
}

/** Venue Smart POS: pick what the guest is having (a new bill, or more on an open one). */
export function PosOrderScreen() {
  const { t } = useTranslation();
  const { params } = useRoute<RouteProp<RootStackParamList, 'VenueSmartPosOrder'>>();
  return (
    <PosPage
      title={t(params.orderId ? 'venueSmartPos.order.addTitle' : 'venueSmartPos.order.title')}
      testID="venue-smart-pos-order-screen"
    >
      {(venueId) => <OrderBody venueId={venueId} params={params} />}
    </PosPage>
  );
}
