import { logs } from '@duncit/logs';

import { WalletFileButton } from '@/components/wallet/WalletFileButton';
import { PayoutStatementFileDocument } from '@/graphql/wallet';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';

/** "Download payout statement" on an earning that has one. Twin of mWeb's
 * PayoutStatementDownload (rule 27). */
export function PayoutStatementButton({ transactionId }: Readonly<{ transactionId: string }>) {
  const { t } = useTranslation();
  return (
    <WalletFileButton
      testID={`wallet-txn-row-${transactionId}-statement`}
      label={t('withdraw.ledger.downloadPayout')}
      failedLabel={t('withdraw.ledger.downloadFailed')}
      fetchFile={async () => {
        const res = await graphqlRequest(
          PayoutStatementFileDocument,
          { transaction_id: transactionId },
          { auth: true },
        );
        return res.myPayoutStatementFile;
      }}
      onError={(error) => logs.mobileApp.warn('WalletScreen', 'downloadPayoutStatement', { error })}
    />
  );
}
