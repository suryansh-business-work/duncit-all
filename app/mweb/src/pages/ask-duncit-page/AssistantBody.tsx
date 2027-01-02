import { Stack, Typography } from '@mui/material';
import { runningToolTitle } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import MarkdownView from './MarkdownView';
import type { Message } from './queries';
import TypingDots from './TypingDots';

/** The words of an answer, and what it is doing while they are still coming. */
export default function AssistantBody({ message }: Readonly<{ message: Message }>) {
  const { t } = useTranslation();
  const streaming = message.status === 'STREAMING';
  const running = streaming ? runningToolTitle(message.tool_calls) : null;
  return (
    <>
      {message.content && <MarkdownView text={message.content} />}
      {streaming && (!message.content || running) && (
        <Stack direction="row" sx={{ alignItems: 'center', gap: 1, mt: message.content ? 1 : 0 }} aria-live="polite">
          <TypingDots />
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {running ? `${running}…` : t('askDuncit.thinking')}
          </Typography>
        </Stack>
      )}
    </>
  );
}
