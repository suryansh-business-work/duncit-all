import type { ComponentProps, ReactNode } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { Reveal } from '@/animations/Reveal';
import { useThemeColors } from '@/hooks/useThemeColors';
import { PRESS_STYLE } from '@duncit/buttons-native';

type IconName = ComponentProps<typeof MaterialIcons>['name'];

/** The card around a section. */
const CARD = {
  borderWidth: 1,
  borderRadius: 24,
  backgroundColor: '$surface',
  marginBottom: 12,
  overflow: 'hidden',
} as const;

interface AccordionProps {
  title: string;
  icon: IconName;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
  testID?: string;
  /** When true, tints the header title + border in the theme danger colour
   * (used to flag a section that has validation errors). */
  error?: boolean;
  /** A bare row on the page ground: no card and no icon (the pod page). */
  plain?: boolean;
  /** A row on a sheet's own surface: no card, its icon without the disc. */
  flat?: boolean;
  /** One line under the title saying what is folded inside. */
  hint?: string;
}

/** A single collapsible section: a 24px surface card whose header is an icon
 * disc and a section title, or a plain row — RN port of mWeb's PodAccordion. */
export function Accordion({
  title,
  icon,
  open,
  onToggle,
  children,
  testID,
  error = false,
  plain = false,
  flat = false,
  hint,
}: Readonly<AccordionProps>) {
  const { accent, danger, muted } = useThemeColors();
  const borderTint = error ? '$danger' : '$cardBorder';
  const titleTint = error ? '$danger' : '$color';
  const glyph = <MaterialIcons name={icon} size={20} color={error ? danger : accent} />;

  return (
    <YStack testID={testID} {...(plain || flat ? null : CARD)} borderColor={borderTint}>
      <XStack
        testID={testID ? `${testID}-header` : undefined}
        role="button"
        tabIndex={0}
        aria-label={hint ? `${title}. ${hint}` : title}
        aria-expanded={open}
        onPress={onToggle}
        alignItems="center"
        gap={12}
        paddingHorizontal={plain ? 0 : 16}
        minHeight={plain ? 56 : 64}
        pressStyle={PRESS_STYLE.control}
      >
        {flat ? glyph : null}
        {plain || flat ? null : (
          <YStack
            width={36}
            height={36}
            borderRadius={18}
            backgroundColor="$soft"
            alignItems="center"
            justifyContent="center"
          >
            {glyph}
          </YStack>
        )}
        <YStack flex={1} paddingVertical={8} gap={2}>
          <Text fontSize={plain ? 16 : 17} fontWeight={plain ? '500' : '600'} color={titleTint}>
            {title}
          </Text>
          {hint ? (
            <Text fontSize={13} color="$muted" numberOfLines={1}>
              {hint}
            </Text>
          ) : null}
        </YStack>
        <MaterialIcons
          name="expand-more"
          size={22}
          color={muted}
          style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}
        />
      </XStack>
      {open ? (
        <Reveal>
          <YStack paddingHorizontal={plain ? 0 : 16} paddingBottom={16} gap={8}>
            {children}
          </YStack>
        </Reveal>
      ) : null}
    </YStack>
  );
}
