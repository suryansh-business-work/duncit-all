import { useState, type ComponentProps, type ReactNode } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';

interface Props {
  testID: string;
  icon: ComponentProps<typeof MaterialIcons>['name'];
  title: string;
  subtitle: string;
  children: ReactNode;
}

/** One thing a buyer is told before paying: a line, a line under it, and the
 * rest on tap. RN twin of mWeb's ProductFactRow. */
export function ProductFactRow({ testID, icon, title, subtitle, children }: Readonly<Props>) {
  const { primary, color: ink } = useThemeColors();
  const [open, setOpen] = useState(false);
  return (
    <YStack testID={testID} borderBottomWidth={1} borderColor="$borderColor">
      <XStack
        testID={`${testID}-header`}
        role="button"
        tabIndex={0}
        aria-label={`${title}. ${subtitle}`}
        aria-expanded={open}
        onPress={() => setOpen((value) => !value)}
        alignItems="center"
        gap={16}
        minHeight={62}
        pressStyle={PRESS_STYLE.row}
      >
        <MaterialIcons name={icon} size={24} color={primary} />
        <YStack flex={1} paddingVertical={8}>
          <Text fontSize={15} fontWeight="700" color="$color">
            {title}
          </Text>
          <Text fontSize={12} color="$muted">
            {subtitle}
          </Text>
        </YStack>
        <MaterialIcons name={open ? 'expand-less' : 'expand-more'} size={24} color={ink} />
      </XStack>
      {open ? (
        <YStack paddingBottom={16} alignItems="flex-start">
          {children}
        </YStack>
      ) : null}
    </YStack>
  );
}
