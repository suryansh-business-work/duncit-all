import { useState } from 'react';
import { TextArea, XStack, YStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { ComposerMic } from '@/components/composer/ComposerMic';
import { ComposerSend } from '@/components/composer/ComposerSend';
import { ComposerVoiceStatus } from '@/components/composer/ComposerVoiceStatus';
import { useComposerDictation } from '@/features/dictation/useComposerDictation';
import { useTranslation } from '@/hooks/useTranslation';

/** The longest question the box takes — the portal's. */
export const ASK_AI_MAX = 4000;

const PAGE = 'crm-app/AskAiComposer';

interface Props {
  busy: boolean;
  /** Resolves false when the question failed and should go back in the box. */
  onSend: (text: string) => Promise<boolean>;
}

/** The question box, its mic and Send. */
export function AskAiComposer({ busy, onSend }: Readonly<Props>) {
  const { t } = useTranslation();
  const [input, setInput] = useState('');
  const dictation = useComposerDictation(setInput, PAGE);
  const send = async () => {
    // Send is off while the box is blank, so there is always a question here.
    const text = input.trim();
    dictation.finish();
    setInput('');
    if (!(await onSend(text))) setInput(text);
  };
  return (
    <YStack gap="$1">
      <XStack gap="$2" alignItems="flex-end">
        <TextArea
          flex={1}
          value={input}
          onChangeText={setInput}
          maxLength={ASK_AI_MAX}
          placeholder={t('crm.components.askAboutThisLead')}
          placeholderTextColor="$muted"
          aria-label={t('crm.components.askAboutThisLead')}
          borderColor="$inputBorder"
          minHeight={48}
          maxHeight={120}
          testID="crm-ask-ai-input"
        />
        <ComposerMic dictation={dictation} typed={input} disabled={busy} testID="crm-ask-ai" />
        <ComposerSend
          label={t('crm.components.send')}
          busy={busy}
          disabled={!input.trim()}
          onPress={() => fireAndForget(send(), logs.crmApp, PAGE, 'send')}
          testID="crm-ask-ai-send"
        />
      </XStack>
      <ComposerVoiceStatus dictation={dictation} testID="crm-ask-ai" />
    </YStack>
  );
}
