import { useState } from 'react';
import { XStack } from 'tamagui';
import { DICTATION_MODE_KEYS, aiSwitchedOffNotice, type DictationMode } from '@duncit/utils';

import { useTranslation } from '@/hooks/useTranslation';
import { raiseAiLimit } from '@/stores/ai-limit.store';
import { AskDictationModeSheet } from './AskDictationModeSheet';
import { AskIconButton } from './AskIconButton';

interface Props {
  /** AI is switched off for the member: the mic looks off, and pressing it says why. */
  off: boolean;
  onStart: () => void;
  /** The current choice and how to change it; without them only the mic shows. */
  mode?: DictationMode;
  onModeChange?: (mode: DictationMode) => void;
  liveSupported?: boolean;
  /** The last words are still being read: the mic waits for them. */
  busy?: boolean;
  /** The only action on the right: drawn in the brand colour. */
  filled?: boolean;
}

/**
 * The composer's mic with its up arrow, as in a video call: the arrow opens the
 * voice typing options (Live, or Live + accuracy check). Off, the mic can still
 * be reached and pressed, and opens the AI dialog. Web twin: DictationMicButton.
 */
export function AskMicButton({
  off,
  onStart,
  mode,
  onModeChange,
  liveSupported = true,
  busy = false,
  filled = false,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const [choosing, setChoosing] = useState(false);
  const explain = () => raiseAiLimit(aiSwitchedOffNotice());
  const mic = (
    <AskIconButton
      icon="mic-none"
      label={t('askDuncit.voice.start')}
      off={off}
      busy={busy}
      filled={filled && !off}
      onPress={off ? explain : onStart}
    />
  );
  if (!mode || !onModeChange) return mic;
  return (
    <XStack
      testID="ask-duncit-mic"
      alignItems="center"
      flexShrink={0}
      borderRadius={22}
      backgroundColor="$soft"
    >
      <AskIconButton
        testID="ask-duncit-mic-options"
        icon="keyboard-arrow-up"
        size={20}
        label={t(DICTATION_MODE_KEYS.open)}
        onPress={() => setChoosing(true)}
      />
      {mic}
      <AskDictationModeSheet
        open={choosing}
        mode={mode}
        liveSupported={liveSupported}
        onChoose={(next) => {
          onModeChange(next);
          setChoosing(false);
        }}
        onClose={() => setChoosing(false)}
      />
    </XStack>
  );
}
