import type { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Separator, Text, XStack, YStack } from 'tamagui';
import { STUDIO_HINT_KEY, autoPodModeCount, type AutoPodActionCounts } from '@duncit/utils';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { STUDIO_LABEL_KEY, type StudioMode } from '@/utils/studio-mode';

const ICONS: Record<StudioMode, ComponentProps<typeof MaterialIcons>['name']> = {
  USER: 'person',
  HOST: 'dashboard',
  VENUE: 'store',
  ECOMM: 'inventory-2',
  CLUB: 'groups',
};

interface RowProps {
  mode: StudioMode;
  active: boolean;
  /** Auto Pods waiting on this role. */
  waiting: number;
  onPress: () => void;
}

function StudioRow({ mode, active, waiting, onPress }: Readonly<RowProps>) {
  const { t } = useTranslation();
  const { accent, onPrimary } = useThemeColors();
  return (
    <XStack
      testID={`sidebar-studio-${mode}`}
      role="button"
      aria-label={t(STUDIO_LABEL_KEY[mode])}
      accessibilityHint={t(STUDIO_HINT_KEY[mode])}
      aria-selected={active}
      accessibilityState={{ selected: active }}
      tabIndex={0}
      onPress={onPress}
      alignItems="center"
      gap={16}
      paddingHorizontal={20}
      paddingVertical={12}
      backgroundColor={active ? '$primarySoft' : undefined}
      pressStyle={PRESS_STYLE.row}
    >
      <YStack
        width={44}
        height={44}
        borderRadius={22}
        alignItems="center"
        justifyContent="center"
        backgroundColor={active ? '$primary' : '$soft'}
      >
        <MaterialIcons name={ICONS[mode]} size={22} color={active ? onPrimary : accent} />
      </YStack>
      <YStack flex={1} minWidth={0} gap={2}>
        <Text numberOfLines={1} fontSize={16} fontWeight="600" color="$color">
          {t(STUDIO_LABEL_KEY[mode])}
        </Text>
        <Text numberOfLines={1} fontSize={13} color={active ? '$color' : '$muted'}>
          {t(STUDIO_HINT_KEY[mode])}
        </Text>
      </YStack>
      {waiting > 0 ? (
        <YStack
          testID={`sidebar-studio-${mode}-count`}
          minWidth={20}
          height={20}
          paddingHorizontal={4}
          borderRadius={10}
          alignItems="center"
          justifyContent="center"
          backgroundColor="$danger"
        >
          <Text fontSize={11} fontWeight="700" color="$onDanger">
            {waiting > 9 ? '9+' : waiting}
          </Text>
        </YStack>
      ) : null}
      {active ? <MaterialIcons name="check" size={24} color={accent} /> : null}
    </XStack>
  );
}

/**
 * "Using Duncit as", under the profile in the same card: User and every studio
 * the account holds, one tap away; the one in effect is marked and ticked.
 * mWeb twin: profile-drawer/StudioList.
 */
export function SidebarStudioList({
  studios,
  mode,
  counts,
  onOpen,
}: Readonly<{
  /** `studioSwitcherRows`'s list; User first. */
  studios: readonly StudioMode[];
  mode: StudioMode;
  counts: AutoPodActionCounts | undefined;
  onOpen: (mode: StudioMode) => void;
}>) {
  const { t } = useTranslation();
  return (
    <YStack testID="sidebar-studios">
      <Separator borderColor="$borderColor" />
      <Text
        accessibilityRole="header"
        paddingHorizontal={20}
        paddingTop={12}
        paddingBottom={8}
        fontSize={13}
        fontWeight="700"
        color="$muted"
      >
        {t('mweb.studioMode.heading')}
      </Text>
      {studios.map((studio, index) => (
        <YStack key={studio}>
          <Separator borderColor="$borderColor" marginLeft={index === 0 ? 0 : 80} />
          <StudioRow
            mode={studio}
            active={studio === mode}
            waiting={studio === 'USER' ? 0 : autoPodModeCount(counts, studio)}
            onPress={() => onOpen(studio)}
          />
        </YStack>
      ))}
    </YStack>
  );
}
