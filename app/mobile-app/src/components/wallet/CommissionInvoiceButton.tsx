import { logs } from '@duncit/logs';

import { WalletFileButton } from '@/components/wallet/WalletFileButton';
import { CommissionInvoiceFileDocument } from '@/graphql/wallet';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';

interface Props {
  transactionId: string;
  releaseDocId: string;
}

/** "Download commission invoice" on a product-sale earning Duncit has invoiced.
 * Twin of mWeb's CommissionInvoiceDownload (rule 27). */
export function CommissionInvoiceButton({ transactionId, releaseDocId }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <WalletFileButton
      testID={`wallet-txn-row-${transactionId}-commission-invoice`}
      label={t('withdraw.ledger.downloadCommissionInvoice')}
      failedLabel={t('withdraw.ledger.commissionInvoiceFailed')}
      fetchFile={async () => {
        const res = await graphqlRequest(
          CommissionInvoiceFileDocument,
          { release_doc_id: releaseDocId },
          { auth: true },
        );
        return res.commissionInvoiceFile;
      }}
      onError={(error) =>
        logs.mobileApp.warn('WalletScreen', 'downloadCommissionInvoice', { error })
      }
    />
  );
}
