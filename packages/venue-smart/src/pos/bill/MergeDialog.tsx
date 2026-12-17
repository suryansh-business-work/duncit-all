import { useQuery } from '@apollo/client/react';
import { Alert } from '@mui/material';
import type { BillActions } from '../desk/useBillActions';
import { PickForm, type PickValues } from '../forms/pick';
import { POS_ORDERS } from '../pos.documents';
import type { PosOrder } from '../pos.types';
import { useVenueSmartCopy } from '../shared/copy';
import LoadState from '../shared/LoadState';
import { useReread } from '../../common/host';
import { showPaise } from '../shared/money';
import PosDialog from '../shared/PosDialog';

interface Props {
  venueId: string;
  order: PosOrder;
  symbol: string;
  actions: BillActions;
  onClose: () => void;
}

/** POS_LIMITS.pageSizeMax: every open bill fits in one read. */
const ALL_OPEN = 100;

/** Pick another open bill; its items move onto this one and it closes as merged. */
export default function MergeDialog({ venueId, order, symbol, actions, onClose }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  const reread = useReread();
  const { data, error, refetch } = useQuery(POS_ORDERS, {
    variables: { venue_id: venueId, status: 'OPEN', page_size: ALL_OPEN },
    fetchPolicy: 'network-only',
  });
  const others = (data?.venuePosOrders.items ?? []).filter((bill) => bill.id !== order.id);
  const options = others.map((bill) => ({
    value: bill.id,
    label: t('venueSmartWebPos.merge.option', { vars: { no: bill.order_no, amount: showPaise(bill.total_paise, symbol) } }),
  }));
  const submit = async (values: PickValues) => {
    if (await actions.merge(order, values.value)) onClose();
  };
  return (
    <PosDialog open title={t('venueSmartWebPos.merge.title', { vars: { no: order.order_no } })} onClose={onClose} testId="merge-dialog">
      <LoadState loading={!data} error={data ? null : error} onRetry={reread(refetch, 'pos.mergeable')} testId="merge-bills">
        {others.length === 0 ? (
          <Alert severity="info">{t('venueSmartWebPos.merge.none')}</Alert>
        ) : (
          <PickForm
            body={t('venueSmartWebPos.merge.body')}
            label={t('venueSmartWebPos.merge.pick')}
            options={options}
            initial=""
            allowNone={false}
            requiredMessage={t('venueSmartWebPos.merge.pick')}
            submitLabel={t('venueSmartWebPos.merge.confirm')}
            testId="merge"
            onSubmit={submit}
            onCancel={onClose}
          />
        )}
      </LoadState>
    </PosDialog>
  );
}
