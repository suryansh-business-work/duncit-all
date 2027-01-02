import type { ReactNode } from 'react';
import { Modal, ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { spacing, typography } from '@duncit/auth-tokens';
import { PRESS_STYLE, TOUCH_TARGET } from '@duncit/buttons-native';

import { ModalSafeArea } from '@/components/ModalSafeArea';
import { ModalThemeScope } from '@/components/ModalThemeScope';
import { useThemeColors } from '@/hooks/useThemeColors';

const FILL = { flex: 1 } as const;
const BODY = { padding: spacing.lg, paddingHorizontal: spacing.screen, gap: spacing.md } as const;

interface Props {
  title: string;
  subtitle: string;
  /** The word on the way back: the list from a pod, Home from everything else. */
  backLabel: string;
  onBack: () => void;
  children: ReactNode;
}

/** A live role's own screen: the way back, a large heading, then its cards. */
export function LivePage({ title, subtitle, backLabel, onBack, children }: Readonly<Props>) {
  const { primary } = useThemeColors();
  return (
    <Modal
      visible
      animationType="slide"
      onRequestClose={onBack}
      supportedOrientations={['portrait', 'landscape']}
    >
      <ModalThemeScope>
        <YStack flex={1} backgroundColor="$background">
          <ModalSafeArea style={FILL}>
            <YStack flex={1} testID="live-page" onAccessibilityEscape={onBack}>
              <ScrollView contentContainerStyle={BODY} showsVerticalScrollIndicator={false}>
                <XStack
                  testID="live-back"
                  role="button"
                  tabIndex={0}
                  aria-label={backLabel}
                  onPress={onBack}
                  alignSelf="flex-start"
                  alignItems="center"
                  gap={spacing.xs}
                  minHeight={TOUCH_TARGET}
                  pressStyle={PRESS_STYLE.control}
                >
                  <MaterialIcons name="chevron-left" size={20} color={primary} />
                  <Text fontSize={typography.size.body} fontWeight="700" color="$primary">
                    {backLabel}
                  </Text>
                </XStack>
                <YStack gap={spacing.xs}>
                  <Text
                    role="heading"
                    fontSize={typography.size.title}
                    fontWeight="800"
                    color="$color"
                  >
                    {title}
                  </Text>
                  <Text fontSize={typography.size.hint} color="$muted">
                    {subtitle}
                  </Text>
                </YStack>
                {children}
              </ScrollView>
            </YStack>
          </ModalSafeArea>
        </YStack>
      </ModalThemeScope>
    </Modal>
  );
}
