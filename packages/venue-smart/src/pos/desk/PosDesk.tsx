import { useCallback, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Grid, Stack } from '@mui/material';
import type { VenuePosOrderType } from '@duncit/gql-types';
import BillPanel from '../bill/BillPanel';
import BillsList from '../bills/BillsList';
import MenuPanel from '../menu/MenuPanel';
import { POS_ORDER } from '../pos.documents';
import type { PosMenu, PosRegister } from '../pos.types';
import ApprovalDialog from '../shared/ApprovalDialog';
import { useSmartFlags } from '../../common/flags';
import { useReread } from '../../common/host';
import type { ToolTabControl } from '../shared/useToolTab';
import { useBillActions } from './useBillActions';

interface Props {
  venueId: string;
  register: PosRegister;
  menu: PosMenu;
  billsTab?: ToolTabControl;
}

/**
 * The open till: the menu on one side and the bill on the other, the bills of
 * the day underneath. Tapping a dish starts a bill (or adds to the one on the
 * desk); picking a bill in the list puts it on the desk.
 */
export default function PosDesk({ venueId, register, menu, billsTab }: Readonly<Props>) {
  const { isOn } = useSmartFlags();
  const reread = useReread();
  const [orderId, setOrderId] = useState<string | null>(null);
  const [newType, setNewType] = useState<VenuePosOrderType>('DINE_IN');
  const bill = useQuery(POS_ORDER, { variables: { id: orderId ?? '' }, skip: !orderId, fetchPolicy: 'cache-and-network' });
  const order = orderId ? (bill.data?.venuePosOrder ?? null) : null;
  const clear = useCallback(() => setOrderId(null), []);
  const actions = useBillActions({
    venueId,
    registerId: register.id,
    order,
    newType,
    onCreated: setOrderId,
    onClosed: clear,
    onStale: reread(bill.refetch, 'pos.order'),
  });

  return (
    <Stack spacing={3}>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: 7 }}>
          <MenuPanel menu={menu} disabled={actions.busy || (Boolean(orderId) && !order)} onAdd={actions.addDish} />
        </Grid>
        <Grid size={{ xs: 12, md: 5 }}>
          <BillPanel
            key={order?.id ?? 'new'}
            venueId={venueId}
            order={order}
            symbol={menu.currency_symbol}
            actions={actions}
            isOn={isOn}
            newType={newType}
            onNewType={setNewType}
            onClear={clear}
            onStale={reread(bill.refetch, 'pos.order')}
            receiptAfterPay={register.settings.print_receipt_after_payment}
          />
        </Grid>
      </Grid>
      <BillsList venueId={venueId} symbol={menu.currency_symbol} onOpen={setOrderId} tab={billsTab} />
      <ApprovalDialog venueId={venueId} approval={actions.approval} />
    </Stack>
  );
}
