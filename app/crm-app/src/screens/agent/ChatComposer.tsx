import { useState } from 'react';
import { TextArea, XStack, YStack } from 'tamagui';

import { ComposerMic } from '@/components/composer/ComposerMic';
import { ComposerSend } from '@/components/composer/ComposerSend';
import { ComposerVoiceStatus } from '@/components/composer/ComposerVoiceStatus';
import { useComposerDictation } from '@/features/dictation/useComposerDictation';

/** The longest message the server reads; it cuts anything after that. */
const MESSAGE_MAX = 1000;

interface Props {
  /** What the empty box says. */
  placeholder: string;
  /** The box's name for screen readers. */
  label: string;
  sendLabel: string;
  /** An answer is on its way: the next message waits. */
  busy: boolean;
  /** The assistant cannot answer at all. */
  disabled?: boolean;
  onSend: (text: string) => void;
  testID: string;
}

/** The message box, its mic and Send at the foot of a chat. */
export function ChatComposer({
  placeholder,
  label,
  sendLabel,
  busy,
  disabled = false,
  onSend,
  testID,
}: Readonly<Props>) {
  const [draft, setDraft] = useState('');
  const dictation = useComposerDictation(setDraft, 'crm-app/ChatComposer');
  const text = draft.trim();
  const blocked = busy || disabled || !text;
  const send = () => {
    if (blocked) return;
    dictation.finish();
    onSend(text);
    setDraft('');
  };
  return (
    <YStack gap="$1">
      <XStack gap="$2" alignItems="flex-end">
        <TextArea
          flex={1}
          value={draft}
          onChangeText={setDraft}
          disabled={disabled}
          opacity={disabled ? 0.5 : 1}
          maxLength={MESSAGE_MAX}
          placeholder={placeholder}
          placeholderTextColor="$muted"
          aria-label={label}
          aria-disabled={disabled}
          borderColor="$inputBorder"
          minHeight={48}
          maxHeight={120}
          testID={testID}
        />
        <ComposerMic
          dictation={dictation}
          typed={draft}
          disabled={busy || disabled}
          testID={testID}
        />
        <ComposerSend
          label={sendLabel}
          busy={busy}
          disabled={blocked}
          onPress={send}
          testID={`${testID}-send`}
        />
      </XStack>
      <ComposerVoiceStatus dictation={dictation} testID={testID} />
    </YStack>
  );
}
