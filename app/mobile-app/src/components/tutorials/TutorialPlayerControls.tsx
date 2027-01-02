import type { ComponentProps, ReactNode } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import {
  nextPlaybackRate,
  TUTORIAL_CAPTION_LABEL_KEYS,
  TUTORIAL_LANGUAGE_LABEL_KEYS,
  type TutorialAudio,
} from '@duncit/utils';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { TutorialCaptions } from '@/hooks/useTutorialCaptions';
import { hitSlopFor } from '@/utils/hit-slop';

type IconName = ComponentProps<typeof MaterialIcons>['name'];

interface ChipProps {
  testID: string;
  label: string;
  icon?: IconName;
  pressed?: boolean;
  onPress: () => void;
  children?: ReactNode;
}

function ControlChip({ testID, label, icon, pressed, onPress, children }: Readonly<ChipProps>) {
  const { color } = useThemeColors();
  return (
    <XStack
      hitSlop={hitSlopFor(32)}
      testID={testID}
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-pressed={pressed}
      onPress={onPress}
      pressStyle={PRESS_STYLE.control}
      minHeight={32}
      minWidth={32}
      paddingHorizontal={8}
      gap={4}
      borderRadius={16}
      backgroundColor="$soft"
      alignItems="center"
      justifyContent="center"
    >
      {icon ? <MaterialIcons name={icon} size={20} color={color} /> : null}
      {children}
    </XStack>
  );
}

interface Props {
  id: string;
  /** The language it is heard in; the button shows when there is another to pick. */
  audio: TutorialAudio;
  onNextAudio: () => void;
  captions: TutorialCaptions;
  rate: number;
  onRate: (rate: number) => void;
  onFullscreen: () => void;
}

/**
 * The small row above the seek bar: the language it is heard in, subtitles
 * (EN → हिन्दी → off), speed and full screen. Subtitles only show when a track is ready. mWeb twin: LearningPlayerControls.
 */
export function TutorialPlayerControls({
  id,
  audio,
  onNextAudio,
  captions,
  rate,
  onRate,
  onFullscreen,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const language = t(TUTORIAL_CAPTION_LABEL_KEYS[captions.choice]);
  const spoken = t(TUTORIAL_LANGUAGE_LABEL_KEYS[audio.language]);
  return (
    <XStack gap={6} justifyContent="flex-end" alignItems="center" flexWrap="wrap">
      {audio.available.length > 1 ? (
        <ControlChip
          testID={`tutorial-audio-${id}`}
          label={t('mweb.tutorials.audioState', { vars: { language: spoken } })}
          icon="record-voice-over"
          onPress={onNextAudio}
        >
          <Text fontSize={12} fontWeight="600" color="$color">
            {spoken}
          </Text>
        </ControlChip>
      ) : null}
      {captions.available.length > 0 ? (
        <ControlChip
          testID={`tutorial-captions-${id}`}
          label={t('mweb.tutorials.captionsState', { vars: { language } })}
          icon={captions.choice === 'off' ? 'closed-caption-disabled' : 'closed-caption'}
          pressed={captions.choice !== 'off'}
          onPress={captions.cycle}
        >
          <Text fontSize={12} fontWeight="600" color="$color">
            {language}
          </Text>
        </ControlChip>
      ) : null}
      <ControlChip
        testID={`tutorial-speed-${id}`}
        label={t('mweb.tutorials.speedState', { vars: { rate } })}
        onPress={() => onRate(nextPlaybackRate(rate))}
      >
        <Text fontSize={12} fontWeight="600" color="$color">
          {t('mweb.tutorials.speedValue', { vars: { rate } })}
        </Text>
      </ControlChip>
      <ControlChip
        testID={`tutorial-fullscreen-${id}`}
        label={t('mweb.tutorials.fullscreen')}
        icon="fullscreen"
        onPress={onFullscreen}
      />
    </XStack>
  );
}
