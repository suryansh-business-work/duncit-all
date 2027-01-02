import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Spinner, Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { StackScreen } from '@/components/StackScreen';
import { PAGE_CONTENT } from '@/components/ui-standard';
import { useLoadingRegion } from '@/components/Skeleton';
import { CoinBalanceCard, CoinHistoryList } from '@/components/duncit-coin';
import { CoinTerms } from '@/components/duncit-coin/CoinTerms';
import { useCoinLedger } from '@/hooks/useCoins';
import { usePublicFinance } from '@/hooks/usePublicFinance';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { RefreshScrollView } from '@/components/PullToRefresh';

/** Duncit Coin — the consumer's loyalty balance and its full ledger. Coins are
 * earned on every successful payment and spent at checkout. RN twin of mWeb's
 * DuncitCoinPage. */
export function DuncitCoinScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { balance, transactions, isLoading, error } = useCoinLedger();
  const { currency } = usePublicFinance();
  const pending = isLoading && !balance;
  const loadingRegion = useLoadingRegion();

  return (
    <StackScreen title={t('mweb.coin.title')} testID="duncit-coin-screen">
      <RefreshScrollView flex={1} showsVerticalScrollIndicator={false}>
        <YStack {...PAGE_CONTENT} gap={spacing.sectionGap}>
          {error ? (
            <Text testID="coin-error" role="alert" fontSize={13} color="$danger">
              {t('mweb.coin.loadError')}
            </Text>
          ) : null}

          <CoinBalanceCard balance={balance} currencySymbol={currency} />
          <CoinTerms place="coinPage" />

          {pending ? (
            <YStack alignItems="center" paddingVertical={24}>
              <Spinner testID="coin-loading" color="$primary" {...loadingRegion} />
            </YStack>
          ) : (
            <CoinHistoryList
              transactions={transactions}
              onOpen={(txnId) => navigation.navigate('DuncitCoinTransaction', { txnId })}
            />
          )}
        </YStack>
      </RefreshScrollView>
    </StackScreen>
  );
}
