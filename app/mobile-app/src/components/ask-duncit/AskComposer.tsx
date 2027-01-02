import { useState } from 'react';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import {
  DICTATION_KEYS,
  endAskDuncitDictation,
  restoreUnsentAskDuncit,
  startAskDuncitDictation,
  type AskDuncitAttachmentView,
  type DictationControls,
  type DictationEnd,
} from '@duncit/utils';

import { useTranslation } from '@/hooks/useTranslation';
import { AskAttachmentChips } from './AskAttachmentChips';
import { AskComposerInput } from './AskComposerInput';
import { AskDictationBar } from './AskDictationBar';
import { AskIconButton } from './AskIconButton';
import { AskMicButton } from './AskMicButton';
import { useAskAttachments } from './useAskAttachments';

interface Props {
  streaming: boolean;
  sending: boolean;
  maxChars: number;
  maxAttachments: number;
  voiceEnabled: boolean;
  /** AI is switched off for the member: the mic looks off, and pressing it says why. */
  voiceOff?: boolean;
  /** The microphone: while it listens the bar shows a live wave instead of the box. */
  dictation: DictationControls;
  onSend: (text: string, attachments: AskDuncitAttachmentView[]) => void | Promise<boolean>;
  onStop: () => void;
}

/**
 * The message box — the twin of mWeb's Composer: attach, text, voice and send
 * in one rounded bar. While there is nothing to send, the mic is the only
 * action on the right. While somebody speaks the bar becomes a live wave.
 */
export function AskComposer(props: Readonly<Props>) {
  const { streaming, sending, maxChars, maxAttachments, voiceEnabled, dictation } = props;
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const files = useAskAttachments(maxAttachments, setError);
  const speaking = dictation.phase === 'LISTENING';
  /** The words are still being read: the box is free, only the mic waits. */
  const reading = dictation.phase === 'READING';
  const busy = sending || files.uploading || speaking;
  const tooLong = text.length > maxChars;
  const hasContent = Boolean(text.trim()) || files.items.length > 0;
  const showSend = !streaming && (hasContent || sending || !voiceEnabled);

  /** A message the server never took goes back in the box; anything typed or attached since wins. */
  const restore = (typed: string, held: AskDuncitAttachmentView[]) => () => {
    setText((now) => now || typed);
    files.restore(held);
  };

  const send = () => {
    if (!hasContent || busy || tooLong || streaming) return;
    restoreUnsentAskDuncit(props.onSend(text.trim(), files.items), restore(text, files.items));
    setText('');
    files.clear();
  };

  /** What was said, sent at once; while an answer is still coming, or when too long, it waits in the box instead. */
  const sendSpoken = (spoken: string) => {
    if (streaming || sending || files.uploading || spoken.length > maxChars) {
      setText(spoken);
      return;
    }
    restoreUnsentAskDuncit(props.onSend(spoken, files.items), restore(spoken, files.items));
    files.clear();
  };

  const report = (failed: string | null) => {
    if (failed) setError(t(failed));
  };

  const startMic = async () => report(await startAskDuncitDictation(dictation.start));

  /** Never fails: a recording that cannot be read resolves to the error to show. */
  const endMic = (end: DictationEnd) => {
    const box = { typed: text.trim(), setText, send: sendSpoken };
    endAskDuncitDictation(end, dictation, box).then(report);
  };

  let barBorder = '$borderColor';
  if (tooLong) barBorder = '$danger';
  else if (focused) barBorder = '$primary';

  return (
    <YStack
      paddingHorizontal={spacing.screen}
      paddingTop={8}
      paddingBottom={8}
      gap={8}
      testID="ask-duncit-composer"
    >
      {reading ? (
        <Text
          testID="ask-duncit-reading"
          fontSize={12}
          color="$muted"
          role="status"
          aria-live="polite"
        >
          {t(DICTATION_KEYS.reading)}
        </Text>
      ) : null}
      {error ? (
        <Text fontSize={12} color="$danger" role="alert" onPress={() => setError(null)}>
          {error}
        </Text>
      ) : null}
      <AskAttachmentChips files={files.items} onRemove={files.remove} />
      <XStack
        testID="ask-duncit-bar"
        alignItems="flex-end"
        padding={4}
        borderWidth={1}
        borderColor={barBorder}
        borderRadius={28}
        backgroundColor="$surface"
      >
        {speaking ? (
          <AskDictationBar levels={dictation.levels} heard={dictation.heard} onEnd={endMic} />
        ) : (
          <>
            {maxAttachments > 0 && (
              <AskIconButton
                icon="attach-file"
                label={t('askDuncit.composer.attach')}
                busy={files.uploading}
                disabled={busy || files.items.length >= maxAttachments}
                onPress={() => {
                  files.pick().catch(() => undefined);
                }}
              />
            )}
            <AskComposerInput text={text} onChangeText={setText} onFocusChange={setFocused} />
            {voiceEnabled && (
              <AskMicButton
                off={props.voiceOff === true}
                mode={dictation.mode}
                onModeChange={dictation.setMode}
                liveSupported={dictation.liveSupported}
                busy={reading}
                filled={!showSend && !streaming}
                onStart={() => {
                  startMic().catch(() => undefined);
                }}
              />
            )}
            {streaming && (
              <AskIconButton
                testID="ask-duncit-stop"
                icon="stop"
                filled
                label={t('askDuncit.composer.stop')}
                onPress={props.onStop}
              />
            )}
            {showSend && (
              <AskIconButton
                testID="ask-duncit-send"
                icon="send"
                filled
                busy={sending}
                disabled={busy || tooLong || !hasContent}
                label={t('askDuncit.composer.send')}
                onPress={send}
              />
            )}
          </>
        )}
      </XStack>
      {tooLong && (
        <Text fontSize={12} color="$danger" role="alert">
          {t('askDuncit.composer.tooLong')}
        </Text>
      )}
    </YStack>
  );
}
