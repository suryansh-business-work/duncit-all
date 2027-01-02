import type { ReactNode } from 'react';
import { Modal, ScrollView } from 'react-native';
import { Text, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { SHEET_SAFE_AREA } from '@/components/DuncitDialog/sheet-body';
import { KeyboardScreen } from '@/components/KeyboardScreen';
import { ModalSafeArea } from '@/components/ModalSafeArea';
import { ModalThemeScope } from '@/components/ModalThemeScope';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  visible: boolean;
  /** Absent while the request is in flight, so nothing closes it. */
  dismiss?: () => void;
  footer: ReactNode;
  children: ReactNode;
}

/** The full resubmission's card: its title and hint over the scrolling form. */
export function ResubmitModal({ visible, dismiss, footer, children }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={dismiss}>
      <ModalThemeScope>
        <KeyboardScreen flush>
          <YStack
            flex={1}
            alignItems="center"
            justifyContent="center"
            testID="pod-resubmit-dialog"
            onAccessibilityEscape={dismiss}
          >
            <YStack
              pressStyle={PRESS_STYLE.surface}
              importantForAccessibility="no"
              role="button"
              aria-label={t('mweb.common.close')}
              onPress={dismiss}
              position="absolute"
              top={0}
              left={0}
              right={0}
              bottom={0}
              backgroundColor="rgba(0,0,0,0.5)"
            />
            <YStack
              width="92%"
              maxWidth={460}
              maxHeight="88%"
              backgroundColor="$background"
              borderRadius={28}
              padding={18}
            >
              <ModalSafeArea edges={[]} style={SHEET_SAFE_AREA}>
                <Text
                  testID="pod-resubmit-title"
                  role="heading"
                  fontSize={17}
                  fontWeight="600"
                  color="$color"
                  paddingBottom={6}
                >
                  {t('mweb.hostPodActions.resubmitTitle')}
                </Text>
                <Text fontSize={12.5} color="$muted" paddingBottom={10}>
                  {t('mweb.hostPodActions.resubmitHint')}
                </Text>
                <ScrollView showsVerticalScrollIndicator={false}>{children}</ScrollView>
                {footer}
              </ModalSafeArea>
            </YStack>
          </YStack>
        </KeyboardScreen>
      </ModalThemeScope>
    </Modal>
  );
}
