import { Stack } from '@mui/material';
import PrintIcon from '@mui/icons-material/Print';
import { DuncitButton } from '@duncit/buttons';
import type { PosOrder } from '../pos.types';
import { useVenueSmartCopy } from '../shared/copy';
import PosDialog from '../shared/PosDialog';
import ReceiptView from './ReceiptView';

interface Props {
  order: PosOrder;
  symbol: string;
  onClose: () => void;
}

/** The bill's receipt on screen, printed by the browser's own print (only the receipt, not the page under it). */
export default function ReceiptDialog({ order, symbol, onClose }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  return (
    <PosDialog open printable title={t('venueSmartWebPos.receipt.title', { vars: { no: order.order_no } })} onClose={onClose} testId="receipt-dialog">
      <Stack spacing={2}>
        <ReceiptView order={order} symbol={symbol} />
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }} data-no-print>
          <DuncitButton onClick={onClose} data-testid="receipt-close">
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
