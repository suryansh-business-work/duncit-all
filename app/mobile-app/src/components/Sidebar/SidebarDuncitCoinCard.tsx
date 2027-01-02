import { MaterialIcons } from '@expo/vector-icons';
import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { Skeleton } from '@/components/Skeleton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { COIN_GOLD_TINT } from '@/constants/coin-gold';
import { useCoinBalance, useCoinGold } from '@/hooks/useCoins';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { MenuRoute } from '@/navigation/types';
import { COIN_DESTINATION } from './profileSections';

/** Full-width Duncit Coin card — RN port of mWeb's <DuncitCoinCard/>: the
 * coin's gold glyph, the earn-back caption, the balance in the accent colour
 * and the way into the ledger. Rendered in User mode only. */
export function SidebarDuncitCoinCard({
  onNavigate,
}: Readonly<{ onNavigate: (route: MenuRoute) => void }>) {
  const { t } = useTranslation();
  const { accent, muted } = useThemeColors();
  const gold = useCoinGold();
  const { balance, isLoading } = useCoinBalance();
  // A balance of 0 is a real answer, so it must not be what the card shows
  // while the query is still deciding — it would tick up a beat later.
  const pending = isLoading && !balance;

  return (
    <YStack paddingHorizontal={spacing.screen} paddingBottom={12}>
      <SurfaceCard
        testID="sidebar-duncit-coin"
        role="button"
        aria-label={t('mweb.coin.title')}
        // One element on native, so the balance it shows rides as the hint.
        accessibilityHint={pending ? undefined : String(balance?.balance ?? 0)}
        tabIndex={0}
        onPress={() => onNavigate(COIN_DESTINATION.route)}
        flexDirection="row"
        alignItems="center"
        gap={12}
        pressStyle={PRESS_STYLE.surface}
      >
        <YStack
          width={44}
          height={44}
          alignItems="center"
          justifyContent="center"
          borderRadius={22}
          backgroundColor={COIN_GOLD_TINT}
        >
          <MaterialIcons name={COIN_DESTINATION.icon} size={22} color={gold} />
        </YStack>
        <YStack flex={1} minWidth={0}>
          <Text numberOfLines={1} fontSize={15} fontWeight="600" color="$color">
            {t('mweb.coin.title')}
          </Text>
          {pending ? (
            <Skeleton width="65%" height={12} />
          ) : (
            <Text numberOfLines={1} fontSize={12} color="$muted">
              {t('mweb.coin.sidebarCaption', { vars: { pct: balance?.earn_pct ?? 0 } })}
            </Text>
          )}
        </YStack>
        {pending ? (
          <Skeleton width={28} height={14} />
        ) : (
          <Text
            testID="sidebar-duncit-coin-balance"
            numberOfLines={1}
            fontSize={16}
            fontWeight="700"
            color={accent}
          >
            {balance?.balance ?? 0}
          </Text>
        )}
        <MaterialIcons name="chevron-right" size={20} color={muted} />
      </SurfaceCard>
    </YStack>
  );
}
