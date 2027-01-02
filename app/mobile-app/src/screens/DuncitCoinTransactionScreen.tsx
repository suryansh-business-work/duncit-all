import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Spinner, Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { coinSupportDraft } from '@duncit/utils';

import { CoinTransactionDetails } from '@/components/duncit-coin';
import { DuncitButton } from '@/components/DuncitButton';
import { EmptyState } from '@/components/EmptyState';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { useLoadingRegion } from '@/components/Skeleton';
import { StackScreen } from '@/components/StackScreen';
import { useCoinTransaction } from '@/hooks/useCoins';
import { useDateFormat } from '@/hooks/useDateFormat';
import { usePublicFinance } from '@/hooks/usePublicFinance';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

/**
 * Duncit Coin → one transaction (duncit-coin/:txnId): the signed amount, every
 * fact the row has and a support ticket already filled in with them. Only rows
 * in the member's own ledger can be found, since the server answers
 * `myCoinTransactions` for the signed-in account alone. mWeb twin:
 * pages/duncit-coin-page/CoinTransactionPage.
 */
export function DuncitCoinTransactionScreen() {
  const { t } = useTranslation();
  const loadingRegion = useLoadingRegion();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { txnId } = useRoute<RouteProp<RootStackParamList, 'DuncitCoinTransaction'>>().params;
  const { txn, loaded, error, retry } = useCoinTransaction(txnId);
  const { formatDate, formatDateTime } = useDateFormat();
  const { currency } = usePublicFinance();
  const format = { formatDate, formatDateTime, currencySymbol: currency };

  let body;
  if (txn) {
    body = (
      <CoinTransactionDetails
        txn={txn}
        format={format}
        onHelp={() => navigation.navigate('SupportTickets', coinSupportDraft(txn, t, format))}
      />
    );
  } else if (loaded) {
    body = (
      <EmptyState
        testID="coin-txn-not-found"
        icon="receipt-long"
        title={t('mweb.coin.notFoundTitle')}
        hint={t('mweb.coin.notFoundBody')}
        actionLabel={t('mweb.coin.backToCoins')}
        onAction={() => navigation.navigate('DuncitCoin')}
        actionTestID="coin-txn-back-to-coins"
      />
    );
  } else if (error) {
    body = (
      <YStack gap={12} alignItems="flex-start">
        <Text testID="coin-txn-error" role="alert" fontSize={13} color="$danger">
          {t('mweb.coin.loadError')}
        </Text>
        <DuncitButton
          label={t('mweb.coin.retry')}
          variant="outline"
          size="sm"
          testID="coin-txn-retry"
          onPress={retry}
        />
      </YStack>
    );
  } else {
    body = (
      <YStack alignItems="center" paddingVertical={48}>
        <Spinner testID="coin-txn-loading" color="$primary" size="large" {...loadingRegion} />
      </YStack>
    );
  }

  return (
    <StackScreen title={t('mweb.coin.detailTitle')} testID="duncit-coin-transaction-screen">
      <RefreshScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          padding: 16,
          paddingHorizontal: spacing.screen,
          paddingBottom: 48,
        }}
      >
        {body}
      </RefreshScrollView>
    </StackScreen>
  );
}
