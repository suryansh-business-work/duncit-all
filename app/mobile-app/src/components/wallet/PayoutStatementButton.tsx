import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { logs } from '@duncit/logs';

import { DuncitButton } from '@/components/DuncitButton';
import { shareBase64File } from '@/components/public-page/publicPageRequests';
import { PayoutStatementFileDocument } from '@/graphql/wallet';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';

/** "Download payout statement" on an earning that has one, saying so when it
 * cannot. Twin of mWeb's PayoutStatementDownload (rule 27). */
export function PayoutStatementButton({ transactionId }: Readonly<{ transactionId: string }>) {
  const { t } = useTranslation();
  const { color: ink } = useThemeColors();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const testID = `wallet-txn-row-${transactionId}-statement`;

  const download = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const res = await graphqlRequest(
        PayoutStatementFileDocument,
        { transaction_id: transactionId },
        { auth: true },
      );
      const file = res.myPayoutStatementFile;
      const shared = await shareBase64File(file.content_base64, file.filename, file.mime);
      if (!shared) throw new Error('the file could not be shared');
    } catch (error) {
      logs.mobileApp.warn('WalletScreen', 'downloadPayoutStatement', { error });
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <YStack marginTop={4}>
      <XStack>
        <DuncitButton
          testID={testID}
          label={t('withdraw.ledger.downloadPayout')}
          variant="ghost"
          tone="neutral"
          size="sm"
          loading={busy}
          icon={<MaterialIcons name="download" size={16} color={ink} />}
          onPress={() => {
            download().catch(() => undefined);
          }}
        />
      </XStack>
      {failed ? (
        <Text testID={`${testID}-error`} role="alert" fontSize={12} color="$danger">
          {t('withdraw.ledger.downloadFailed')}
        </Text>
      ) : null}
    </YStack>
  );
}
