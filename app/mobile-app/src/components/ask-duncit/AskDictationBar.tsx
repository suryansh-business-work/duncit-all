import { Spinner, Text, XStack, YStack } from 'tamagui';
import { DICTATION_BARS, DICTATION_KEYS, type DictationEnd } from '@duncit/utils';

import { useTranslation } from '@/hooks/useTranslation';
import { AskIconButton } from './AskIconButton';

interface Props {
  /** Loudness from 0 to 1, oldest first: one bar each. */
  levels: readonly number[];
  /** The words are being read: the buttons wait. */
  reading?: boolean;
  /** The words heard so far, written live above the wave. */
  heard?: string;
  onEnd: (end: DictationEnd) => void;
}

/** The wave's height; the quietest bar is a dot. */
const WAVE_HEIGHT = 28;
const DOT = 2;
/** The live words: at most three lines, the newest kept in sight. */
const HEARD_LINES = 3;
/** One name per place in the wave: a bar keeps its place while the sound moves through it. */
const BAR_IDS = Array.from({ length: DICTATION_BARS }, (_unused, place) => `bar-${place}`);

/**
 * The message box while somebody speaks, as in every chat app: throw it away,
 * a live wave, put the words in the box, or send them at once. Web twin:
 * DictationBar in @duncit/ui.
 */
export function AskDictationBar({ levels, reading = false, heard = '', onEnd }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <YStack flex={1} minWidth={0}>
      {heard ? (
        <Text
          testID="ask-duncit-heard"
          fontSize={15}
          color="$color"
          numberOfLines={HEARD_LINES}
          ellipsizeMode="head"
          paddingHorizontal={8}
          paddingTop={4}
        >
          {heard}
        </Text>
      ) : null}
      <XStack alignItems="center" gap={4} testID="ask-duncit-dictation">
        <AskIconButton
          icon="close"
          label={t(DICTATION_KEYS.cancel)}
          disabled={reading}
          onPress={() => onEnd('CANCEL')}
        />
        <Text position="absolute" opacity={0} role="status" aria-live="polite" pointerEvents="none">
          {t(reading ? DICTATION_KEYS.reading : DICTATION_KEYS.listening)}
        </Text>
        {reading ? (
          <YStack flex={1} alignItems="center">
            <Spinner size="small" color="$muted" />
          </YStack>
        ) : (
          <XStack
            flex={1}
            minWidth={0}
            height={WAVE_HEIGHT}
            alignItems="center"
            justifyContent="flex-end"
            gap={3}
            overflow="hidden"
            aria-hidden
            testID="ask-duncit-wave"
          >
            {BAR_IDS.map((id, place) => {
              const level = levels[place] ?? 0;
              return (
                <YStack
                  key={id}
                  width={DOT}
                  height={DOT + level * (WAVE_HEIGHT - DOT)}
                  borderRadius={DOT}
                  backgroundColor={level > 0 ? '$color' : '$muted'}
                />
              );
            })}
          </XStack>
        )}
        <AskIconButton
          icon="stop"
          label={t(DICTATION_KEYS.done)}
          disabled={reading}
          onPress={() => onEnd('KEEP')}
        />
        <AskIconButton
          icon="arrow-upward"
          filled
          label={t(DICTATION_KEYS.send)}
          disabled={reading}
          onPress={() => onEnd('SEND')}
        />
      </XStack>
    </YStack>
  );
}
