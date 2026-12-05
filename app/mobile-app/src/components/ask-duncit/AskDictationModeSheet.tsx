import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { DICTATION_MODE_KEYS, DICTATION_MODES, type DictationMode } from '@duncit/utils';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { DuncitDialog } from '@/components/DuncitDialog';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  open: boolean;
  mode: DictationMode;
  liveSupported: boolean;
  onChoose: (mode: DictationMode) => void;
  onClose: () => void;
}

/**
 * Voice typing options, opened from the arrow beside the mic: Live, or Live +
 * accuracy check. Web twin: the menu of DictationMicButton in @duncit/ui.
 */
export function AskDictationModeSheet({
  open,
  mode,
  liveSupported,
  onChoose,
  onClose,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { primary } = useThemeColors();
  return (
    <DuncitDialog
      open={open}
      onClose={onClose}
      testID="ask-duncit-dictation-mode"
      title={t(DICTATION_MODE_KEYS.title)}
      closeLabel={t('askDuncit.close')}
      variant="sheet"
    >
      <YStack gap={8} role="radiogroup" aria-label={t(DICTATION_MODE_KEYS.title)}>
        {DICTATION_MODES.map((choice) => {
          const chosen = mode === choice;
          return (
            <XStack
              key={choice}
              testID={`ask-duncit-dictation-mode-${choice}`}
              role="radio"
              aria-checked={chosen}
              tabIndex={0}
              gap={12}
              padding={12}
              borderRadius={16}
              borderWidth={1}
              borderColor={chosen ? '$primary' : '$borderColor'}
              alignItems="flex-start"
              pressStyle={PRESS_STYLE.inline}
              onPress={() => onChoose(choice)}
            >
              <YStack width={24} paddingTop={2}>
                {chosen ? <MaterialIcons name="check" size={20} color={primary} /> : null}
              </YStack>
              <YStack flex={1} gap={2}>
                <Text fontSize={15} fontWeight="600" color="$color">
                  {t(DICTATION_MODE_KEYS[choice].label)}
                </Text>
                <Text fontSize={13} color="$muted">
                  {t(DICTATION_MODE_KEYS[choice].hint)}
                </Text>
              </YStack>
            </XStack>
          );
        })}
        {liveSupported ? null : (
          <Text fontSize={12} color="$muted" testID="ask-duncit-dictation-unavailable">
            {t(DICTATION_MODE_KEYS.unavailable)}
          </Text>
        )}
      </YStack>
    </DuncitDialog>
  );
}
