import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import {
  coinAmountText,
  coinLedgerLabelKey,
  coinTransactionFacts,
  type CoinFactFormat,
} from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useCoinGold } from '@/hooks/useCoins';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { CoinTransaction } from '@/stores/coin.store';
import { CoinDirectionDisc } from './CoinHistoryList';

interface Props {
  txn: CoinTransaction;
  format: CoinFactFormat;
  /** Opens the support ticket already filled in with this transaction. */
  onHelp: () => void;
}

/**
 * One coin transaction in full: the signed amount on top, every fact the row
 * has (shared with mWeb through @duncit/utils coinTransactionFacts), and at the
 * bottom a way to raise a ticket about it. mWeb twin:
 * pages/duncit-coin-page/CoinTransactionDetails.
 */
export function CoinTransactionDetails({ txn, format, onHelp }: Readonly<Props>) {
  const { t } = useTranslation();
  const gold = useCoinGold();
  const { onPrimary } = useThemeColors();
  const credit = txn.type === 'CREDIT';
  const facts = coinTransactionFacts(txn, t, format);

  return (
    <YStack gap={20} testID="coin-txn-details">
      <SurfaceCard flexDirection="row" alignItems="center" gap={16}>
        <CoinDirectionDisc credit={credit} />
        <YStack flex={1}>
          <Text
            testID="coin-txn-amount"
            fontSize={32}
            fontWeight="700"
            color={credit ? gold : '$color'}
          >
            {coinAmountText(txn)}
          </Text>
          <Text fontSize={14} color="$muted">
            {t(coinLedgerLabelKey(txn))} · {format.formatDateTime(txn.created_at)}
          </Text>
        </YStack>
      </SurfaceCard>

      <SurfaceCard paddingVertical={4}>
        {facts.map((fact, index) => (
          <XStack
            key={fact.id}
            testID={`coin-txn-fact-${fact.id}`}
            justifyContent="space-between"
            gap={16}
            paddingVertical={12}
            borderTopWidth={index > 0 ? 1 : 0}
            borderColor="$borderColor"
          >
            <Text fontSize={14} color="$muted">
              {fact.label}
            </Text>
            <Text
              flex={1}
              fontSize={14}
              fontWeight="600"
              color="$color"
              textAlign="right"
              selectable
            >
              {fact.value}
            </Text>
          </XStack>
        ))}
      </SurfaceCard>

      <YStack gap={8} alignItems="flex-start">
        <Text role="heading" fontSize={14} fontWeight="700" color="$color">
          {t('mweb.coin.needHelp')}
        </Text>
        <DuncitButton
          label={t('mweb.coin.getHelp')}
          icon={<MaterialIcons name="support-agent" size={18} color={onPrimary} />}
          testID="coin-txn-get-help"
          onPress={onHelp}
        />
      </YStack>
    </YStack>
  );
}
