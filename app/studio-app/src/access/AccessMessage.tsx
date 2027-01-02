import type { ComponentProps, ReactNode } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { Reveal } from '@/animations/Reveal';
import { AppBackground } from '@/components/AppBackground';
import { useThemeColors } from '@/hooks/useThemeColors';

interface AccessMessageProps {
  testID: string;
  icon: ComponentProps<typeof MaterialIcons>['name'];
  title: string;
  body?: string;
  /** Announced as an alert (an error) rather than read as a heading. */
  alert?: boolean;
  children?: ReactNode;
}

/** A full screen with one message and its actions — the gate's every state. */
export function AccessMessage({
  testID,
  icon,
  title,
  body,
  alert = false,
  children,
}: Readonly<AccessMessageProps>) {
  const { accent } = useThemeColors();
  return (
    <YStack flex={1} testID={testID}>
      <AppBackground />
      <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1 }}>
        <YStack
          flex={1}
          justifyContent="center"
          alignItems="center"
          padding={spacing.xl}
          paddingHorizontal={spacing.screen}
        >
          <Reveal enter={0} style={{ alignSelf: 'stretch', alignItems: 'center', gap: spacing.lg }}>
            <YStack
              width={72}
              height={72}
              borderRadius={999}
              backgroundColor="$soft"
              alignItems="center"
              justifyContent="center"
            >
              <MaterialIcons name={icon} size={36} color={accent} />
            </YStack>
            <Text
              role={alert ? 'alert' : 'heading'}
              fontSize={20}
              fontWeight="700"
              color="$color"
              textAlign="center"
            >
              {title}
            </Text>
            {body ? (
              <Text fontSize={14} color="$muted" textAlign="center" maxWidth={360}>
                {body}
              </Text>
            ) : null}
            <YStack
              gap={spacing.sm}
              alignSelf="stretch"
              maxWidth={360}
              width="100%"
              marginHorizontal="auto"
            >
              {children}
            </YStack>
          </Reveal>
        </YStack>
      </SafeAreaView>
    </YStack>
  );
}
