import { Modal } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { ScrollView, Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE, withAlpha } from '@duncit/buttons-native';
import type { NearbyPlace } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { ModalSafeArea } from '@/components/ModalSafeArea';
import { ModalThemeScope } from '@/components/ModalThemeScope';
import { PodCard, POD_CARD_RAIL_WIDTH } from '@/components/home/PodCard';
import { useDetailNav } from '@/hooks/useDetailNav';
import type { NearbyPod } from '@/hooks/useNearbyPods';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { hitSlopFor } from '@/utils/hit-slop';

/** Wide enough for the rail-width pod card with room either side; the whole width on a phone. */
const PANEL_MAX_WIDTH = 360;

interface Props {
  place: NearbyPlace<NearbyPod> | null;
  onClose: () => void;
}

/**
 * What a pin opens: a side panel with the pod card of each pod on at that
 * place and "View full pod" under each, so the map stays where it was until
 * the member chooses to leave it. mWeb twin: NearbyPodDrawer.
 */
export function NearbyPodPanel({ place, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const { color, onPrimary, background } = useThemeColors();
  const { openPod } = useDetailNav();
  const open = (pod: NearbyPod) => {
    onClose();
    openPod(pod.club_slug, pod.pod_id, pod.id);
  };

  return (
    <Modal visible={Boolean(place)} transparent animationType="fade" onRequestClose={onClose}>
      <ModalThemeScope>
        <XStack
          flex={1}
          justifyContent="flex-end"
          testID="nearby-pod-panel"
          onAccessibilityEscape={onClose}
        >
          {/* The veil over the map: a touch target, not a control — the close button and Back are the screen-reader ways out. */}
          <YStack
            testID="nearby-panel-backdrop"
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
          <YStack width="100%" maxWidth={PANEL_MAX_WIDTH} backgroundColor="$background">
            <ModalSafeArea edges={['top', 'bottom']} style={{ flex: 1 }}>
              <XStack alignItems="center" gap={8} padding={16}>
                <YStack flex={1}>
                  <Text role="heading" fontSize={17} fontWeight="700" color="$color">
                    {t('discoverNearby.drawerTitle')}
                  </Text>
                  {place ? (
                    <Text fontSize={13} color="$muted">
                      {t('discoverNearby.distance', {
                        vars: { distance: String(place.distance_km) },
                      })}
                    </Text>
                  ) : null}
                </YStack>
                <XStack
                  hitSlop={hitSlopFor(40)}
                  testID="nearby-panel-close"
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
              <ScrollView contentContainerStyle={{ alignItems: 'center', paddingBottom: 24 }}>
                <YStack gap={20} width={POD_CARD_RAIL_WIDTH}>
                  {(place?.pods ?? []).map((pod) => (
                    <YStack key={pod.id} gap={8}>
                      <PodCard pod={pod} width={POD_CARD_RAIL_WIDTH} onPress={() => open(pod)} />
                      <DuncitButton
                        testID={`nearby-view-full-${pod.id}`}
                        label={t('discoverNearby.viewFull')}
                        icon={<MaterialIcons name="open-in-full" size={18} color={onPrimary} />}
                        onPress={() => open(pod)}
                        fullWidth
                      />
                    </YStack>
                  ))}
                </YStack>
              </ScrollView>
            </ModalSafeArea>
          </YStack>
        </XStack>
      </ModalThemeScope>
    </Modal>
  );
}
