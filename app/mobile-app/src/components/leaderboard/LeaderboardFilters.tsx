import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import {
  LEADERBOARD_CATEGORIES,
  LEADERBOARD_PERIODS,
  LEADERBOARD_PERIOD_KEY,
  LEADERBOARD_TAB_KEY,
  type LeaderboardCategory,
  type LeaderboardPeriodKey,
} from '@duncit/utils';
import { PillTabs } from '@/components/PillTabs';
import { useTranslation } from '@/hooks/useTranslation';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { hitSlopFor } from '@/utils/hit-slop';

type ChipTone = '$onPrimary' | '$color';

interface ChipProps {
  label: string;
  selected: boolean;
  testID: string;
  onPress: () => void;
  /** The resting fill: `$surface` on a sheet, `$soft` on the page ground. */
  rest?: '$surface' | '$soft';
}

/** One pill of a chip row — also the Studio's role switcher (studio-options). */
export function FilterChip({
  label,
  selected,
  testID,
  onPress,
  rest = '$surface',
}: Readonly<ChipProps>) {
  const ink: ChipTone = selected ? '$onPrimary' : '$color';
  return (
    <XStack
      hitSlop={hitSlopFor(36)}
      testID={testID}
      role="tab"
      aria-label={label}
      aria-selected={selected}
      tabIndex={0}
      onPress={onPress}
      height={36}
      alignItems="center"
      justifyContent="center"
      paddingHorizontal={12}
      borderRadius={999}
      backgroundColor={selected ? '$primary' : rest}
      pressStyle={PRESS_STYLE.control}
    >
      <Text fontSize={13} fontWeight="600" color={ink} numberOfLines={1}>
        {label}
      </Text>
    </XStack>
  );
}

/** The five boards as soft pills that wrap. mWeb twin: the page's chip strip. */
export function LeaderboardCategoryTabs({
  value,
  onChange,
}: Readonly<{ value: LeaderboardCategory; onChange: (next: LeaderboardCategory) => void }>) {
  const { t } = useTranslation();
  return (
    <XStack flexWrap="wrap" gap={8} marginHorizontal={spacing.screen} role="tablist">
      {LEADERBOARD_CATEGORIES.map((category) => (
        <FilterChip
          key={category}
          testID={`leaderboard-tab-${category}`}
          label={t(LEADERBOARD_TAB_KEY[category])}
          selected={category === value}
          rest="$soft"
          onPress={() => onChange(category)}
        />
      ))}
    </XStack>
  );
}

/** This month / this year / all time — underline tabs. mWeb twin: the page's
 * period DuncitTabs. */
export function LeaderboardPeriodToggle({
  value,
  onChange,
}: Readonly<{ value: LeaderboardPeriodKey; onChange: (next: LeaderboardPeriodKey) => void }>) {
  const { t } = useTranslation();
  return (
    <YStack marginHorizontal={spacing.screen}>
      <PillTabs<LeaderboardPeriodKey>
        underline
        testIDPrefix="leaderboard-period"
        ariaLabel={t('mweb.a11y.leaderboardPeriod')}
        value={value}
        onChange={onChange}
        tabs={LEADERBOARD_PERIODS.map((period) => ({
          key: period,
          labelKey: LEADERBOARD_PERIOD_KEY[period],
        }))}
      />
    </YStack>
  );
}
