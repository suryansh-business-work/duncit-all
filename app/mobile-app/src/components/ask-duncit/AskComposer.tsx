import { useState } from 'react';
import { TextInput } from 'react-native';
import { Text, XStack, YStack } from 'tamagui';
import { appendHeard, toggleAskDuncitMic, type AskDuncitAttachmentView } from '@duncit/utils';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { AskAttachmentChips } from './AskAttachmentChips';
import { AskIconButton } from './AskIconButton';
import { AskMicButton } from './AskMicButton';
import { useAskAttachments } from './useAskAttachments';

type VoiceError = 'PERMISSION' | 'UNSUPPORTED' | 'FAILED';

interface Props {
  streaming: boolean;
  sending: boolean;
  maxChars: number;
  maxAttachments: number;
  voiceEnabled: boolean;
  /** AI is switched off for the member: the mic looks off, and pressing it says why. */
  voiceOff?: boolean;
  recording: boolean;
  transcribing: boolean;
  onSend: (text: string, attachments: AskDuncitAttachmentView[]) => void;
  onStop: () => void;
  onRecordStart: () => Promise<VoiceError | null>;
  onRecordStop: () => Promise<string | null>;
}

/** One line of the box's text; the bar's controls are centred on it. */
const LINE_HEIGHT = 22;
const FONT_SIZE = 16;

/**
 * The message box — the twin of mWeb's Composer: attach, text, voice and send
 * in one rounded bar. The hint is drawn by us on ONE line with an ellipsis: a
 * multiline TextInput wraps its own, which opened the box two lines tall on a
 * narrow phone. While there is nothing to send, the mic is the only action on
 * the right.
 */
export function AskComposer(props: Readonly<Props>) {
  const { streaming, sending, maxChars, maxAttachments, voiceEnabled, recording, transcribing } =
    props;
  const { t } = useTranslation();
  const { color: ink } = useThemeColors();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const files = useAskAttachments(maxAttachments, setError);
  const busy = sending || files.uploading || transcribing;
  const tooLong = text.length > maxChars;
  const hasContent = Boolean(text.trim()) || files.items.length > 0;
  const showSend = !streaming && (hasContent || sending || !voiceEnabled);
  const placeholder = t(recording ? 'askDuncit.voice.listening' : 'askDuncit.composer.placeholder');

  const send = () => {
    if (!hasContent || busy || tooLong || streaming) return;
    props.onSend(text.trim(), files.items);
    setText('');
    files.clear();
  };

  const toggleMic = async () => {
    const voice = { start: props.onRecordStart, stop: props.onRecordStop };
    const failed = await toggleAskDuncitMic(recording, voice, (heard) =>
      setText((prev) => appendHeard(prev, heard)),
    );
    if (failed) setError(t(failed));
  };

  let barBorder = '$borderColor';
  if (tooLong) barBorder = '$danger';
  else if (focused) barBorder = '$primary';

  return (
    <YStack
      paddingHorizontal={16}
      paddingTop={8}
      paddingBottom={8}
      gap={8}
      testID="ask-duncit-composer"
    >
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
        <YStack
          flex={1}
          minWidth={0}
          minHeight={44}
          paddingHorizontal={8}
          justifyContent="center"
          position="relative"
        >
          {text ? null : (
            <Text
              testID="ask-duncit-placeholder"
              position="absolute"
              left={8}
              right={8}
              pointerEvents="none"
              numberOfLines={1}
              ellipsizeMode="tail"
              fontSize={FONT_SIZE}
              lineHeight={LINE_HEIGHT}
              color="$muted"
              // The field already carries this as its label for a screen reader.
              aria-hidden
            >
              {placeholder}
            </Text>
          )}
          <TextInput
            testID="ask-duncit-input"
            accessibilityLabel={t('askDuncit.composer.label')}
            accessibilityHint={placeholder}
            value={text}
            onChangeText={setText}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            multiline
            style={{
              maxHeight: LINE_HEIGHT * 5,
              paddingVertical: 0,
              color: ink,
              fontSize: FONT_SIZE,
              lineHeight: LINE_HEIGHT,
            }}
          />
        </YStack>
        {voiceEnabled && (
          <AskMicButton
            recording={recording}
            transcribing={transcribing}
            off={props.voiceOff === true}
            onToggle={() => {
              toggleMic().catch(() => undefined);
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
      </XStack>
      {tooLong && (
        <Text fontSize={12} color="$danger" role="alert">
          {t('askDuncit.composer.tooLong')}
        </Text>
      )}
    </YStack>
  );
}
