import { useLazyQuery } from '@apollo/client/react';
import { logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { PayoutStatementButton, type PayoutStatementFile } from '@duncit/ui';
import { COMMISSION_INVOICE_FILE } from '../queries';

interface Props {
  transactionId: string;
  releaseDocId: string;
}

/** "Download commission invoice" on a product sales earning that has one. */
export default function CommissionInvoiceDownload({ transactionId, releaseDocId }: Readonly<Props>) {
  const { t } = useTranslation();
  // Never cached: the file's base64 has no place in the store.
  const [fetchFile] = useLazyQuery<{ commissionInvoiceFile: PayoutStatementFile }, { release_doc_id: string }>(
    COMMISSION_INVOICE_FILE,
    { fetchPolicy: 'no-cache' }
  );
  return (
    <PayoutStatementButton
      testId={`wallet-transaction-${transactionId}-commission-invoice`}
      label={t('withdraw.ledger.downloadCommissionInvoice')}
      failedLabel={t('withdraw.ledger.commissionInvoiceFailed')}
      fetchFile={async () => {
        // Rejects on an error, which the button then shows.
        const { data } = await fetchFile({ variables: { release_doc_id: releaseDocId } });
        return data?.commissionInvoiceFile;
      }}
      onError={(error) => logs.portal['partners-app'].warn('WalletPage', 'downloadCommissionInvoice', { error })}
    />
  );
}
