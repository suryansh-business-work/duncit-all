import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { coinAmountText, coinLedgerLabelKey } from '@duncit/utils';

import { RiseItem } from '@/animations/RiseItem';
import { SectionHeader } from '@/components/SectionHeader';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useCoinGold } from '@/hooks/useCoins';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { CoinTransaction } from '@/stores/coin.store';

/** The 40px soft disc with the in/out arrow — the row's and the details hero's mark. */
export function CoinDirectionDisc({ credit }: Readonly<{ credit: boolean }>) {
  const { muted } = useThemeColors();
  return (
    <YStack
      width={40}
      height={40}
      borderRadius={20}
      alignItems="center"
      justifyContent="center"
      backgroundColor="$soft"
    >
      <MaterialIcons name={credit ? 'call-received' : 'call-made'} size={20} color={muted} />
    </YStack>
  );
}

/** One ledger row; a press opens its details. A CREDIT reads "+N" in gold, a
 * DEBIT "−N" in the body colour — the sign is what distinguishes them, so it is
 * never colour alone. A grant that expires says how long it lasts on a line of
 * its own. */
function CoinRow({
  txn,
  gold,
  divided,
  onOpen,
}: Readonly<{
  txn: CoinTransaction;
  gold: string;
  divided: boolean;
  onOpen: (txnId: string) => void;
}>) {
  const { t } = useTranslation();
  const { muted } = useThemeColors();
  const { formatDate, formatDateTime } = useDateFormat();
  const credit = txn.type === 'CREDIT';
  const label = t(coinLedgerLabelKey(txn));
  const amount = coinAmountText(txn);
  const amountColor = credit ? gold : '$color';
  const title = txn.reason || label;

  return (
    <XStack
      testID={`coin-row-${txn.id}`}
      role="button"
      tabIndex={0}
      aria-label={`${title}, ${amount}`}
      onPress={() => onOpen(txn.id)}
      pressStyle={PRESS_STYLE.surface}
      alignItems="flex-start"
      gap={12}
      paddingVertical={12}
      borderTopWidth={divided ? 1 : 0}
      borderColor="$borderColor"
    >
      <CoinDirectionDisc credit={credit} />
      <YStack flex={1}>
        <Text fontSize={14} fontWeight="600" color="$color">
          {title}
        </Text>
        <Text fontSize={12} color="$muted">
          {label} · {formatDateTime(txn.created_at)}
        </Text>
        {txn.expires_at ? (
          <Text testID={`coin-row-valid-${txn.id}`} fontSize={12} fontWeight="600" color="$muted">
            {t('mweb.coin.validTill', { vars: { date: formatDate(txn.expires_at) } })}
          </Text>
        ) : null}
      </YStack>
      <Text fontSize={14} fontWeight="700" color={amountColor}>
        {amount}
      </Text>
      <YStack alignSelf="center">
        <MaterialIcons name="chevron-right" size={22} color={muted} />
      </YStack>
    </XStack>
  );
}

interface Props {
  transactions: readonly CoinTransaction[];
  /** Opens one transaction's details. */
  onOpen: (txnId: string) => void;
}

/** The coin ledger — rows inside one card under the section header. RN twin
 * of mWeb's duncit-coin-page/CoinHistoryList. */
export function CoinHistoryList({ transactions, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  const gold = useCoinGold();

  return (
    <YStack gap={10}>
      <SectionHeader title={t('mweb.coin.historyTitle')} />
      <SurfaceCard paddingVertical={4}>
        {transactions.length === 0 ? (
          <Text testID="coin-history-empty" fontSize={14} color="$muted" paddingVertical={12}>
            {t('mweb.coin.historyEmpty')}
          </Text>
        ) : (
          transactions.map((txn, rowIndex) => (
            <RiseItem key={txn.id} index={rowIndex}>
              <CoinRow txn={txn} gold={gold} divided={rowIndex > 0} onOpen={onOpen} />
            </RiseItem>
          ))
        )}
      </SurfaceCard>
    </YStack>
  );
}
