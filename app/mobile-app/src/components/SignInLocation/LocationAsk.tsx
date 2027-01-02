import type { ReactNode } from 'react';
import { Modal, useWindowDimensions, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { LOCATION_ART_RATIO, locationAskArt } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { ModalSafeArea } from '@/components/ModalSafeArea';
import { ModalThemeScope } from '@/components/ModalThemeScope';
import { useEffectiveScheme } from '@/hooks/useEffectiveScheme';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  /** The OS is being asked; the choice by hand stays open meanwhile. */
  locating: boolean;
  onAllow: () => void;
  onManual: () => void;
  /** The city picker, over this screen. */
  children?: ReactNode;
}

/** The little map with its pins. Decoration only. */
function MapArt() {
  const mode = useEffectiveScheme();
  const { width, height } = useWindowDimensions();
  // As wide as the mockup draws it, narrower on a small or short phone.
  const artWidth = Math.min(340, width - spacing.xl * 2, height * 0.4 * LOCATION_ART_RATIO);
  return (
    <View
      testID="location-ask-art"
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <SvgXml xml={locationAskArt(mode)} width={artWidth} height={artWidth / LOCATION_ART_RATIO} />
    </View>
  );
}

/**
 * Right after a login or a signup with no saved city: the whole screen asks for
 * the location, before the OS's own prompt. Back is the same as choosing by
 * hand. mWeb twin: app-header/LocationAsk.
 */
export function LocationAsk({ locating, onAllow, onManual, children }: Readonly<Props>) {
  const { t } = useTranslation();
  const { height } = useWindowDimensions();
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
                paddingTop={spacing.xl}
                paddingBottom={spacing.xxl}
              >
                <YStack flex={1} alignItems="center">
                  <YStack marginTop={Math.min(70, height * 0.08)} marginBottom={spacing.xl}>
                    <MapArt />
                  </YStack>
                  <Text
                    role="heading"
                    fontSize={27}
                    lineHeight={35}
                    fontWeight="700"
                    color="$color"
                    textAlign="center"
                  >
                    {t('mweb.locationAsk.title')}
                  </Text>
                  <Text
                    fontSize={16}
                    lineHeight={24}
                    color="$muted"
                    textAlign="center"
                    marginTop={spacing.md}
                  >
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
                    tone="neutral"
                    size="lg"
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
