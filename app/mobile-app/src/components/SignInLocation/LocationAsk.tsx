import type { ReactNode } from 'react';
import { Modal } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { DuncitButton } from '@/components/DuncitButton';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { ModalSafeArea } from '@/components/ModalSafeArea';
import { ModalThemeScope } from '@/components/ModalThemeScope';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  /** The OS is being asked; the choice by hand stays open meanwhile. */
  locating: boolean;
  onAllow: () => void;
  onManual: () => void;
  /** The city picker, over this screen. */
  children?: ReactNode;
}

/** A pin on a soft circle with two smaller ones around it. Decoration only. */
function PinArt() {
  const { accent } = useThemeColors();
  return (
    <YStack
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      width={200}
      height={200}
      borderRadius={100}
      backgroundColor="$soft"
      alignItems="center"
      justifyContent="center"
    >
      <MaterialIcons name="location-on" size={88} color={accent} />
      <YStack position="absolute" top={28} left={26} opacity={0.55}>
        <MaterialIcons name="place" size={40} color={accent} />
      </YStack>
      <YStack position="absolute" bottom={36} right={30} opacity={0.55}>
        <MaterialIcons name="place" size={32} color={accent} />
      </YStack>
    </YStack>
  );
}

/**
 * Right after a login or a signup with no saved city: the whole screen asks for
 * the location, before the OS's own prompt. Back is the same as choosing by
 * hand. mWeb twin: app-header/LocationAsk.
 */
export function LocationAsk({ locating, onAllow, onManual, children }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Modal visible animationType="fade" onRequestClose={onManual}>
      <ModalThemeScope>
        <ErrorBoundary>
          <YStack flex={1} backgroundColor="$background" testID="location-ask">
            <ModalSafeArea style={{ flex: 1 }}>
              <YStack
                flex={1}
                width="100%"
                maxWidth={480}
                alignSelf="center"
                paddingHorizontal={spacing.screen}
                paddingVertical={spacing.xl}
              >
                <YStack flex={1} alignItems="center" justifyContent="center" gap={spacing.lg}>
                  <PinArt />
                  <Text
                    role="heading"
                    fontSize={24}
                    fontWeight="800"
                    color="$color"
                    textAlign="center"
                  >
                    {t('mweb.locationAsk.title')}
                  </Text>
                  <Text fontSize={15} color="$muted" textAlign="center">
                    {t('mweb.locationAsk.body')}
                  </Text>
                </YStack>
                <YStack gap={spacing.sm}>
                  <DuncitButton
                    testID="location-ask-allow"
                    label={t('mweb.locationAsk.allow')}
                    size="lg"
                    fullWidth
                    loading={locating}
                    onPress={onAllow}
                  />
                  <DuncitButton
                    testID="location-ask-manual"
                    label={t('mweb.locationAsk.manual')}
                    variant="ghost"
                    fullWidth
                    onPress={onManual}
                  />
                </YStack>
              </YStack>
            </ModalSafeArea>
            {children}
          </YStack>
        </ErrorBoundary>
      </ModalThemeScope>
    </Modal>
  );
}
