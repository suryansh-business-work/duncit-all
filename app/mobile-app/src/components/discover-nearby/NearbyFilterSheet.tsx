import { Modal } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE, withAlpha } from '@duncit/buttons-native';
import type { NearbyFilterValues } from '@duncit/forms/schemas';

import { SHEET_SAFE_AREA } from '@/components/DuncitDialog/sheet-body';
import { ModalSafeArea } from '@/components/ModalSafeArea';
import { ModalThemeScope } from '@/components/ModalThemeScope';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

import { NearbyFilterForm } from './NearbyFilterForm';

interface Props {
  open: boolean;
  values: NearbyFilterValues;
  onClose: () => void;
  onApply: (values: NearbyFilterValues) => void;
}

/**
 * The nearby filter as a bottom sheet: the title, a close button and the
 * form. The form mounts each time the sheet opens, so it starts from the
 * values in use. mWeb twin: the page's ResponsiveDialog + NearbyFilterForm.
 */
export function NearbyFilterSheet({ open, values, onClose, onApply }: Readonly<Props>) {
  const { t } = useTranslation();
  const { color, background } = useThemeColors();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <ModalThemeScope>
        <YStack
          flex={1}
          justifyContent="flex-end"
          testID="nearby-filter-sheet"
          onAccessibilityEscape={onClose}
        >
          <YStack
            testID="nearby-filter-backdrop"
            accessible={false}
            importantForAccessibility="no"
            onPress={onClose}
            position="absolute"
            top={0}
            left={0}
            right={0}
            bottom={0}
            backgroundColor={withAlpha(background, 0.6)}
          />
          <YStack backgroundColor="$background" borderTopLeftRadius={28} borderTopRightRadius={28}>
            <ModalSafeArea edges={['bottom']} style={SHEET_SAFE_AREA}>
              <XStack
                alignItems="center"
                justifyContent="space-between"
                paddingHorizontal={16}
                paddingTop={16}
              >
                <Text role="heading" fontSize={17} fontWeight="600" color="$color">
                  {t('discoverNearby.filter.title')}
                </Text>
                <XStack
                  testID="nearby-filter-close"
                  role="button"
                  aria-label={t('discoverNearby.close')}
                  tabIndex={0}
                  onPress={onClose}
                  width={40}
                  height={40}
                  borderRadius={20}
                  alignItems="center"
                  justifyContent="center"
                  backgroundColor="$surface"
                  pressStyle={PRESS_STYLE.surface}
                >
                  <MaterialIcons name="close" size={20} color={color} />
                </XStack>
              </XStack>
              <NearbyFilterForm values={values} onApply={onApply} />
            </ModalSafeArea>
          </YStack>
        </YStack>
      </ModalThemeScope>
    </Modal>
  );
}
