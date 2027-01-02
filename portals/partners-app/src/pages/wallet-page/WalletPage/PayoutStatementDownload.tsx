import { useLazyQuery } from '@apollo/client/react';
import { logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { PayoutStatementButton, type PayoutStatementFile } from '@duncit/ui';
import { PAYOUT_STATEMENT_FILE } from '../queries';

/** "Download payout statement" on an earning that has one. */
export default function PayoutStatementDownload({ transactionId }: Readonly<{ transactionId: string }>) {
  const { t } = useTranslation();
  // Never cached: the file's base64 has no place in the store.
  const [fetchFile] = useLazyQuery<{ myPayoutStatementFile: PayoutStatementFile }, { transaction_id: string }>(
    PAYOUT_STATEMENT_FILE,
    { fetchPolicy: 'no-cache' }
  );
  return (
    <PayoutStatementButton
      testId={`wallet-transaction-${transactionId}-statement`}
      label={t('withdraw.ledger.downloadPayout')}
      failedLabel={t('withdraw.ledger.downloadFailed')}
      fetchFile={async () => {
        const result = await fetchFile({ variables: { transaction_id: transactionId } });
        if (result.error) throw result.error;
        return result.data?.myPayoutStatementFile;
      }}
      onError={(error) => logs.portal['partners-app'].warn('WalletPage', 'downloadPayoutStatement', { error })}
    />
  );
}
