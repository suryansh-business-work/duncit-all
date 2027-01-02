import { useEffect, useState } from 'react';
import { Modal } from 'react-native';
import { ModalSafeArea } from '@/components/ModalSafeArea';
import { SHEET_SAFE_AREA } from '@/components/DuncitDialog/sheet-body';
import { MaterialIcons } from '@expo/vector-icons';
import { ScrollView, Text, XStack, YStack } from 'tamagui';

import { ModalThemeScope } from '@/components/ModalThemeScope';
import { Section, OptionChipRow } from '@/components/home/HomeFilterParts';
import { useThemeColors } from '@/hooks/useThemeColors';
import { hitSlopFor } from '@/utils/hit-slop';
import {
  DEFAULT_HOST_PODS_FILTERS,
  HOST_PRICE_OPTIONS,
  HOST_TIME_OPTIONS,
  HOST_TYPE_OPTIONS,
  type HostPodsFilters,
  type HostPriceFilter,
  type HostTimeFilter,
  type HostTypeFilter,
} from '@/utils/host-pods-filters';
import { useTranslation } from '@/hooks/useTranslation';
import { PRESS_STYLE } from '@duncit/buttons-native';

interface Props {
  open: boolean;
  initial: HostPodsFilters;
  onApply: (filters: HostPodsFilters) => void;
  onClose: () => void;
}

/** Staged Type/Time/Price filter sheet for "Your pods": Apply commits the draft,
 * Reset restores the default (Upcoming), the ✕/backdrop closes without changes.
 * Mirrors mWeb's HostPodsFilterSheet. */
export function HostPodsFilterSheet({ open, initial, onApply, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const { color: ink } = useThemeColors();
  const [draft, setDraft] = useState<HostPodsFilters>(initial);

  useEffect(() => {
    if (open) setDraft(initial);
  }, [open, initial]);

  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <ModalThemeScope>
        <YStack
          flex={1}
          justifyContent="flex-end"
          testID="host-pods-filter-sheet"
          onAccessibilityEscape={onClose}
        >
          <YStack
            pressStyle={PRESS_STYLE.surface}
            importantForAccessibility="no"
            role="button"
            aria-label={t('mweb.common.closeFilters')}
            onPress={onClose}
            position="absolute"
            top={0}
            left={0}
            right={0}
            bottom={0}
            backgroundColor="rgba(0,0,0,0.5)"
          />
          <YStack
            backgroundColor="$background"
            borderTopLeftRadius={28}
            borderTopRightRadius={28}
            maxHeight="82%"
          >
            <ModalSafeArea edges={['bottom']} style={SHEET_SAFE_AREA}>
              <XStack alignItems="center" justifyContent="space-between" padding={16}>
                <Text
                  testID="host-pods-filter-title"
                  role="heading"
                  fontSize={17}
                  fontWeight="600"
                  color="$color"
                >
                  Filter pods
                </Text>
                <XStack
                  hitSlop={hitSlopFor(40)}
                  pressStyle={PRESS_STYLE.surface}
                  testID="host-filter-close"
                  tabIndex={0}
                  role="button"
                  aria-label={t('mweb.common.close')}
                  onPress={onClose}
                  width={40}
                  height={40}
                  alignItems="center"
                  justifyContent="center"
                  borderRadius={20}
                  backgroundColor="$surface"
                >
                  <MaterialIcons name="close" size={20} color={ink} />
                </XStack>
              </XStack>
              <ScrollView paddingHorizontal={16}>
                <YStack gap={16} paddingBottom={8}>
                  <Section title={t('mweb.hostManage.type')}>
                    <OptionChipRow
                      testIDPrefix="host-filter-type"
                      options={HOST_TYPE_OPTIONS}
                      value={draft.type}
                      onSelect={(v) => setDraft((d) => ({ ...d, type: v as HostTypeFilter }))}
                    />
                  </Section>
                  <Section title={t('mweb.hostManage.time')}>
                    <OptionChipRow
                      testIDPrefix="host-filter-time"
                      options={HOST_TIME_OPTIONS}
                      value={draft.time}
                      onSelect={(v) => setDraft((d) => ({ ...d, time: v as HostTimeFilter }))}
                    />
                  </Section>
                  <Section title={t('mweb.common.price')}>
                    <OptionChipRow
                      testIDPrefix="host-filter-price"
                      options={HOST_PRICE_OPTIONS}
                      value={draft.price}
                      onSelect={(v) => setDraft((d) => ({ ...d, price: v as HostPriceFilter }))}
                    />
                  </Section>
                </YStack>
              </ScrollView>
              <XStack gap={12} padding={16}>
                <XStack
                  testID="host-filter-reset"
                  tabIndex={0}
                  role="button"
                  aria-label={t('mweb.common.resetFilters')}
                  onPress={() => setDraft(DEFAULT_HOST_PODS_FILTERS)}
                  flex={1}
                  height={52}
                  alignItems="center"
                  justifyContent="center"
                  borderRadius={999}
                  borderWidth={1}
                  borderColor="$borderColor"
                  pressStyle={PRESS_STYLE.control}
                >
                  <Text fontSize={15} fontWeight="600" color="$color">
                    Reset
                  </Text>
                </XStack>
                <XStack
                  testID="host-filter-apply"
                  tabIndex={0}
                  role="button"
                  aria-label={t('mweb.common.applyFilters')}
                  onPress={() => onApply(draft)}
                  flex={1}
                  height={52}
                  alignItems="center"
                  justifyContent="center"
                  borderRadius={999}
                  backgroundColor="$primary"
                  pressStyle={PRESS_STYLE.solid}
                >
                  <Text fontSize={15} fontWeight="600" color="$onPrimary">
                    Apply
                  </Text>
                </XStack>
              </XStack>
            </ModalSafeArea>
          </YStack>
        </YStack>
      </ModalThemeScope>
    </Modal>
  );
}
