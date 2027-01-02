import { Modal } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE, withAlpha } from '@duncit/buttons-native';
import type { NearbyFilterValues } from '@duncit/forms/schemas';

import { SHEET_SAFE_AREA } from '@/components/DuncitDialog/sheet-body';
import { PillTabs, type PillTab } from '@/components/PillTabs';
import { ModalSafeArea } from '@/components/ModalSafeArea';
import { ModalThemeScope } from '@/components/ModalThemeScope';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

import { NearbyFilterForm } from './NearbyFilterForm';
import { MAP_LAYERS, type MapLayer } from './nearby-map-styles';
import { hitSlopFor } from '@/utils/hit-slop';

const LAYER_TABS: readonly PillTab<MapLayer>[] = MAP_LAYERS.map((key) => ({
  key,
  labelKey: `discoverNearby.layer.${key}`,
}));

interface Props {
  open: boolean;
  values: NearbyFilterValues;
  /** The map style — shown here, not over the map, and applied at once (it filters nothing). */
  layer: MapLayer;
  onLayer: (layer: MapLayer) => void;
  onClose: () => void;
  onApply: (values: NearbyFilterValues) => void;
}

/**
 * The nearby filter as a bottom sheet: the title, a close button, the map
 * style (applied at once) and the form. The form mounts each time the sheet opens, so it starts from the
 * values in use. mWeb twin: the page's ResponsiveDialog + NearbyFilterForm.
 */
export function NearbyFilterSheet({
  open,
  values,
  layer,
  onLayer,
  onClose,
  onApply,
}: Readonly<Props>) {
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
                  hitSlop={hitSlopFor(40)}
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
              <YStack gap={8} paddingTop={16}>
                <Text paddingHorizontal={16} fontSize={14} fontWeight="600" color="$color">
                  {t('discoverNearby.layer.label')}
                </Text>
                <PillTabs
                  tabs={LAYER_TABS}
                  value={layer}
                  onChange={onLayer}
                  ariaLabel={t('discoverNearby.layer.label')}
                  testIDPrefix="nearby-layer"
                />
              </YStack>
              <NearbyFilterForm values={values} onApply={onApply} />
            </ModalSafeArea>
          </YStack>
        </YStack>
      </ModalThemeScope>
    </Modal>
  );
}
