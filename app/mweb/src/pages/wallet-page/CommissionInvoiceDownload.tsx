import { useTranslation } from '../../i18n/useTranslation';
import { COMMISSION_INVOICE_FILE } from './queries';
import WalletFileDownload from './WalletFileDownload';

interface Props {
  transactionId: string;
  releaseDocId: string;
}

/** "Download commission invoice" on a product-sale earning Duncit has invoiced. */
export default function CommissionInvoiceDownload({ transactionId, releaseDocId }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <WalletFileDownload
      query={COMMISSION_INVOICE_FILE}
      variables={{ release_doc_id: releaseDocId }}
      field="commissionInvoiceFile"
      testId={`wallet-transaction-${transactionId}-commission-invoice`}
      label={t('withdraw.ledger.downloadCommissionInvoice')}
      failedLabel={t('withdraw.ledger.commissionInvoiceFailed')}
      action="downloadCommissionInvoice"
    />
  );
}
