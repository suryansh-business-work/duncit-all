import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { AppImage } from '@/components/AppImage';
import { useTranslation } from '@/hooks/useTranslation';
import { radii } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

interface Props {
  urls: string[];
  max: number;
  onRemove: (url: string) => void;
  /** No Pexels tab is offered, so the hint must not mention it. */
  deviceOnly?: boolean;
}

/**
 * What has been picked so far, across both tabs — the Tamagui twin of the
 * package's SelectionTray (rule 27).
 *
 * Numbered, because the first image is the cover: a strip that only shows which
 * ones were chosen leaves "which one shows on the card?" unanswered.
 */
export function SelectionTray({ urls, max, onRemove, deviceOnly = false }: Readonly<Props>) {
  const { t } = useTranslation();
  const emptyHintKey = deviceOnly ? 'mweb.createPod.pickUpToFromPhone' : 'mweb.createPod.pickUpTo';
  return (
    <YStack gap={6} testID="cover-selection-tray">
      <XStack alignItems="center" gap={8}>
        <Text fontSize={13} fontWeight="600" color="$color">
          {t('mweb.createPod.selected')}
        </Text>
        <YStack
          paddingHorizontal={8}
          paddingVertical={2}
          borderRadius={999}
          backgroundColor={urls.length ? '$primary' : '$soft'}
        >
          <Text fontSize={12} fontWeight="600" color={urls.length ? '$onPrimary' : '$muted'}>
            {t('mweb.createPod.selectedCount', { vars: { count: urls.length, max } })}
          </Text>
        </YStack>
        {urls.length > 0 ? (
          <Text fontSize={11.5} color="$muted">
            {t('mweb.createPod.firstIsCover')}
          </Text>
        ) : null}
      </XStack>
      {urls.length === 0 ? (
        <Text fontSize={11.5} color="$muted">
          {t(emptyHintKey, { vars: { max } })}
        </Text>
      ) : (
        <XStack gap={8} flexWrap="wrap">
          {urls.map((url, index) => (
            <YStack
              key={url}
              width={72}
              height={72}
              borderRadius={radii.xs}
              overflow="hidden"
              borderWidth={index === 0 ? 2 : 1}
              borderColor={index === 0 ? '$primary' : '$borderColor'}
              backgroundColor="$surface"
            >
              <AppImage source={{ uri: url }} style={{ width: 72, height: 72 }} />
              <YStack
                position="absolute"
                left={4}
                bottom={4}
                paddingHorizontal={5}
                borderRadius={6}
                backgroundColor="rgba(0,0,0,0.62)"
              >
                <Text fontSize={10.5} fontWeight="700" color="#ffffff">
                  {index + 1}
                </Text>
              </YStack>
              <XStack
                testID={`cover-tray-remove-${index}`}
                tabIndex={0}
                hitSlop={12}
                role="button"
                aria-label={t('mweb.createPod.remove')}
                onPress={() => onRemove(url)}
                position="absolute"
                top={2}
                right={2}
                width={20}
                height={20}
                alignItems="center"
                justifyContent="center"
                borderRadius={10}
                backgroundColor="rgba(0,0,0,0.55)"
                pressStyle={PRESS_STYLE.control}
              >
                <MaterialIcons name="close" size={12} color="#ffffff" />
              </XStack>
            </YStack>
          ))}
        </XStack>
      )}
    </YStack>
  );
}
