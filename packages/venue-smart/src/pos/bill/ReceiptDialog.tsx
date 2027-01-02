import { Stack } from '@mui/material';
import PrintIcon from '@mui/icons-material/Print';
import { DuncitButton } from '@duncit/buttons';
import type { PosOrder } from '../pos.types';
import { neutralButtonSx, onPhone, useIsPhone } from '../../common/phone';
import { useVenueSmartCopy } from '../shared/copy';
import PosDialog from '../shared/PosDialog';
import ReceiptReceived from './ReceiptReceived';
import ReceiptView from './ReceiptView';

interface Props {
  order: PosOrder;
  symbol: string;
  onClose: () => void;
}

/** The bill's receipt on screen, printed by the browser's own print (only the receipt, not the page under it). */
export default function ReceiptDialog({ order, symbol, onClose }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  const phone = useIsPhone();
  return (
    <PosDialog open printable title={t('venueSmartWebPos.receipt.title', { vars: { no: order.order_no } })} onClose={onClose} testId="receipt-dialog">
      <Stack spacing={2}>
        {phone && order.status === 'PAID' ? <ReceiptReceived paidPaise={order.paid_paise} symbol={symbol} /> : null}
        <ReceiptView order={order} symbol={symbol} />
        <Stack direction="row" sx={[{ justifyContent: 'flex-end', gap: 1 }, onPhone({ '& > *': { flex: 1 } })]} data-no-print>
          <DuncitButton variant={phone ? 'outlined' : 'text'} sx={neutralButtonSx} onClick={onClose} data-testid="receipt-close">
            {t('venueSmartWebPos.common.close')}
          </DuncitButton>
          <DuncitButton variant="contained" startIcon={<PrintIcon />} onClick={() => globalThis.print()} data-testid="receipt-print">
            {t('venueSmartWebPos.receipt.print')}
          </DuncitButton>
        </Stack>
      </Stack>
    </PosDialog>
  );
}
