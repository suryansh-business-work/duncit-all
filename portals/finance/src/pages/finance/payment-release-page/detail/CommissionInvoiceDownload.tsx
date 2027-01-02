import { useLazyQuery } from '@apollo/client/react';
import { useTranslation } from '@duncit/app-settings';
import { logs } from '@duncit/logs';
import { PayoutStatementButton, type PayoutStatementFile } from '@duncit/ui';
import { COMMISSION_INVOICE_FILE } from '../queries';

interface Props {
  releaseDocId: string;
  invoiceNo: string;
}

/** Downloads Duncit's commission tax invoice on a seller payout. */
export default function CommissionInvoiceDownload({ releaseDocId, invoiceNo }: Readonly<Props>) {
  const { t } = useTranslation();
  // Never cached: the file's base64 has no place in the store.
  const [fetchFile] = useLazyQuery<{ commissionInvoiceFile: PayoutStatementFile }, { release_doc_id: string }>(
    COMMISSION_INVOICE_FILE,
    { fetchPolicy: 'no-cache' }
  );
  return (
    <PayoutStatementButton
      testId={`release-commission-invoice-${releaseDocId}`}
      label={t('finance.paymentRelease.commissionInvoice', { vars: { number: invoiceNo } })}
      failedLabel={t('finance.paymentRelease.commissionInvoiceFailed')}
      fetchFile={async () => {
        // Rejects on an error, which the button then shows.
        const { data } = await fetchFile({ variables: { release_doc_id: releaseDocId } });
        return data?.commissionInvoiceFile;
      }}
      onError={(error) => logs.portal.finance.warn('PaymentRelease', 'downloadCommissionInvoice', { error })}
    />
  );
}
