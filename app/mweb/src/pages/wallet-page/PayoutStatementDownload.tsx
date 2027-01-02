import { useTranslation } from '../../i18n/useTranslation';
import { PAYOUT_STATEMENT_FILE } from './queries';
import WalletFileDownload from './WalletFileDownload';

/** "Download payout statement" on an earning that has one. */
export default function PayoutStatementDownload({ transactionId }: Readonly<{ transactionId: string }>) {
  const { t } = useTranslation();
  return (
    <WalletFileDownload
      query={PAYOUT_STATEMENT_FILE}
      variables={{ transaction_id: transactionId }}
      field="myPayoutStatementFile"
      testId={`wallet-transaction-${transactionId}-statement`}
      label={t('withdraw.ledger.downloadPayout')}
      failedLabel={t('withdraw.ledger.downloadFailed')}
      action="downloadPayoutStatement"
    />
  );
}
