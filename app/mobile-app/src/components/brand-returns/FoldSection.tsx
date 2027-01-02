import { useState, type ReactNode } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';

interface Props {
  title: string;
  /** Where it stands, read without opening it. */
  summary: string;
  icon: 'local-shipping' | 'payments' | 'history' | 'receipt-long' | 'inventory-2';
  /** Open from the start, e.g. when something in it needs attention. */
  defaultOpen?: boolean;
  testID: string;
  children: ReactNode;
}

/** A folded block: title and standing, opened on a press. mWeb twin: FoldSection. */
export function FoldSection({
  title,
  summary,
  icon,
  defaultOpen = false,
  testID,
  children,
}: Readonly<Props>) {
  const { primary } = useThemeColors();
  const [open, setOpen] = useState(defaultOpen);
  return (
    <YStack borderTopWidth={1} borderColor="$borderColor">
      <XStack
        testID={testID}
        role="button"
        aria-expanded={open}
        aria-label={`${title}, ${summary}`}
        tabIndex={0}
        alignItems="center"
        gap={12}
        minHeight={52}
        paddingVertical={8}
        pressStyle={PRESS_STYLE.row}
        onPress={() => setOpen((value) => !value)}
      >
        <MaterialIcons name={icon} size={20} color={primary} />
        <YStack flex={1}>
          <Text fontSize={14} fontWeight="700" color="$color">
            {title}
          </Text>
          {summary ? (
            <Text fontSize={12} color="$muted">
              {summary}
            </Text>
          ) : null}
        </YStack>
        <MaterialIcons name={open ? 'expand-less' : 'expand-more'} size={20} color={primary} />
      </XStack>
      {open ? (
        <YStack gap={8} paddingBottom={12}>
          {children}
        </YStack>
      ) : null}
    </YStack>
  );
}
