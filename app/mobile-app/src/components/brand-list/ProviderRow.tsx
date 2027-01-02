import type { ComponentProps, ReactNode } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { useThemeColors } from '@/hooks/useThemeColors';

interface Props {
  icon: ComponentProps<typeof MaterialIcons>['name'];
  title: string;
  subtitle: string;
  chip: ReactNode;
}

/** One provider a brand needs to go live: what it is, which account, and its standing. mWeb twin: brand-details-page/ProviderRow. */
export function ProviderRow({ icon, title, subtitle, chip }: Readonly<Props>) {
  const { accent } = useThemeColors();
  return (
    <XStack
      alignItems="center"
      gap={spacing.md}
      paddingVertical={spacing.sm}
      borderTopWidth={1}
      borderColor="$borderColor"
    >
      <MaterialIcons name={icon} size={24} color={accent} />
      <YStack flex={1} minWidth={0}>
        <Text fontSize={15} fontWeight="700" color="$color">
          {title}
        </Text>
        <Text fontSize={13} color="$muted">
          {subtitle}
        </Text>
      </YStack>
      {chip}
    </XStack>
  );
}
