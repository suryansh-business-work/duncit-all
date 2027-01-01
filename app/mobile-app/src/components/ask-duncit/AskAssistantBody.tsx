import { Text, XStack } from 'tamagui';
import { runningToolTitle, type AskDuncitMessageView } from '@duncit/utils';

import { useTranslation } from '@/hooks/useTranslation';
import { AskMarkdown } from './AskMarkdown';
import { AskTypingDots } from './AskTypingDots';

/** The answer so far, and what the assistant is doing while more is coming — the twin of mWeb's AssistantBody. */
export function AskAssistantBody({ message }: Readonly<{ message: AskDuncitMessageView }>) {
  const { t } = useTranslation();
  const streaming = message.status === 'STREAMING';
  const running = streaming ? runningToolTitle(message.tool_calls) : null;
  return (
    <>
      {message.content ? <AskMarkdown text={message.content} /> : null}
      {streaming && (!message.content || running) ? (
        <XStack gap={8} alignItems="center" marginTop={message.content ? 8 : 0} aria-live="polite">
          <AskTypingDots />
          <Text fontSize={14} color="$muted" flexShrink={1}>
            {running ? `${running}…` : t('askDuncit.thinking')}
          </Text>
        </XStack>
      ) : null}
    </>
  );
}
