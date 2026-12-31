import { useState, type ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Separator, Text, XStack, YStack } from 'tamagui';
import {
  STUDIO_HINT_KEY,
  autoPodModeCount,
  type AutoPodActionCounts,
  type PartnerStudioMode,
} from '@duncit/utils';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { STUDIO_LABEL_KEY, type StudioMode } from '@/utils/studio-mode';

const ICONS: Record<PartnerStudioMode, ComponentProps<typeof MaterialIcons>['name']> = {
  HOST: 'dashboard',
  VENUE: 'store',
  ECOMM: 'inventory-2',
  CLUB: 'groups',
};

interface RowProps {
  mode: PartnerStudioMode;
  active: boolean;
  /** Auto Pods waiting on this role. */
  waiting: number;
  onPress: () => void;
}

function StudioRow({ mode, active, waiting, onPress }: Readonly<RowProps>) {
  const { t } = useTranslation();
  const { accent } = useThemeColors();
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
        backgroundColor="$soft"
      >
        <MaterialIcons name={ICONS[mode]} size={22} color={accent} />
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
          paddingHorizontal={5}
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
 * The studios this account can open, under the profile in the same card: one
 * tap jumps into it. Closed, the first one and "Show more"; the one in effect
 * carries the tick. mWeb twin: profile-drawer/StudioList.
 */
export function SidebarStudioList({
  studios,
  mode,
  counts,
  onOpen,
}: Readonly<{
  /** `studioSwitchOrder`'s list; at least one. */
  studios: readonly PartnerStudioMode[];
  mode: StudioMode;
  counts: AutoPodActionCounts | undefined;
  onOpen: (mode: PartnerStudioMode) => void;
}>) {
  const { t } = useTranslation();
  const { accent } = useThemeColors();
  const [open, setOpen] = useState(false);
  const shown = open ? studios : studios.slice(0, 1);
  return (
    <YStack testID="sidebar-studios">
      {shown.map((studio, index) => (
        <YStack key={studio}>
          <Separator borderColor="$borderColor" marginLeft={index === 0 ? 0 : 80} />
          <StudioRow
            mode={studio}
            active={studio === mode}
            waiting={autoPodModeCount(counts, studio)}
            onPress={() => onOpen(studio)}
          />
        </YStack>
      ))}
      {studios.length > 1 ? (
        <>
          <Separator borderColor="$borderColor" />
          <XStack
            testID="sidebar-studios-toggle"
            role="button"
            aria-expanded={open}
            accessibilityState={{ expanded: open }}
            tabIndex={0}
            onPress={() => setOpen((was) => !was)}
            alignItems="center"
            justifyContent="center"
            gap={8}
            minHeight={48}
            pressStyle={PRESS_STYLE.row}
          >
            <Text fontSize={15} fontWeight="600" color="$accent">
              {open
                ? t('mweb.studioMode.showLess')
                : t('mweb.studioMode.showMore', { vars: { count: studios.length - 1 } })}
            </Text>
            <MaterialIcons name={open ? 'expand-less' : 'expand-more'} size={22} color={accent} />
          </XStack>
        </>
      ) : null}
    </YStack>
  );
}
