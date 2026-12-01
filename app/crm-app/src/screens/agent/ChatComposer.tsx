import { useState } from 'react';
import { TextArea, XStack } from 'tamagui';

import { TabIconButton } from '@/screens/lead/tabs/TabIconButton';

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

/** The message box and Send at the foot of a chat. */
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
  const blocked = busy || disabled || !draft.trim();
  const send = () => {
    if (blocked) return;
    onSend(draft);
    setDraft('');
  };
  return (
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
      <TabIconButton
        icon="send"
        label={sendLabel}
        onPress={send}
        disabled={blocked}
        tone="accent"
        testID={`${testID}-send`}
      />
    </XStack>
  );
}
