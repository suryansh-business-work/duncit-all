import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '../../i18n/useTranslation';
import { useOrderDownloads } from '../order-detail-page/useOrderDownloads';

interface Props {
  /** The checkout's first shipment — its number names the saved file. */
  order: Readonly<{ id: string; order_no: string; payment_id: string }>;
}

/** Duncit's invoice for a checkout's payment, saved as a PDF. */
export default function CheckoutInvoiceButton({ order }: Readonly<Props>) {
  const { t } = useTranslation();
  const downloads = useOrderDownloads(order);
  return (
    <DuncitButton
      size="small"
      variant="outlined"
      startIcon={<DownloadRoundedIcon />}
      loading={downloads.invoiceBusy}
      onClick={downloads.downloadInvoice}
      data-testid={`checkout-invoice-${order.payment_id}`}
      sx={{ alignSelf: 'flex-start' }}
    >
      {t('mweb.podShopOrders.invoice')}
    </DuncitButton>
  );
}
