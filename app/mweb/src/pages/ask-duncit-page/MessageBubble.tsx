import { memo } from 'react';
import { Box, Chip, Stack, Typography } from '@mui/material';
import AttachFileIcon from '@mui/icons-material/AttachFile';
import { errorKey, repeatKeys, runningToolTitle, toolStatusKey, visibleToolCalls } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { bubbleRadiusSx } from '../support-chat/calmStyles';
import ActionCard from './ActionCard';
import AnswerActions from './AnswerActions';
import { riseInSx } from './askMotion';
import MarkdownView from './MarkdownView';
import type { Message } from './queries';
import TypingDots from './TypingDots';

interface Props {
  message: Message;
  canRollback: boolean;
  voice: boolean;
  speaking: boolean;
  onDecide: (actionId: string, approve: boolean) => void;
  onRollback: (actionId: string) => void;
  onRate: (messageId: string, rating: 'UP' | 'DOWN') => void;
  onSpeak: (messageId: string, text: string) => void;
}

/** What the assistant did for this answer, as quiet labels. Its own plumbing is never shown. */
function ToolSteps({ calls }: Readonly<{ calls: Message['tool_calls'] }>) {
  const { t } = useTranslation();
  const shown = visibleToolCalls(calls).filter((call) => call.status !== 'RUNNING');
  if (!shown.length) return null;
  const keys = repeatKeys(shown.map((call) => call.name));
  return (
    <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75, mb: 1 }}>
      {shown.map((call, i) => (
        <Chip key={keys[i]} size="small" variant="outlined" label={`${call.title} · ${t(toolStatusKey(call.status))}`} sx={{ maxWidth: '100%', color: 'text.secondary' }} />
      ))}
    </Stack>
  );
}

function AssistantBody({ message }: Readonly<{ message: Message }>) {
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

function MessageBubble({ message, canRollback, voice, speaking, onDecide, onRollback, onRate, onSpeak }: Readonly<Props>) {
  const { t } = useTranslation();
  const mine = message.role === 'user';
  const done = message.status === 'COMPLETE' || message.status === 'STOPPED';
  const failed = message.status === 'FAILED' || Boolean(message.error_code);
  return (
    <Stack sx={{ alignItems: mine ? 'flex-end' : 'flex-start', gap: 0.75 }} data-testid={`ask-duncit-message-${message.role}`}>
      <Box
        sx={[
          {
            // The answer gets the width of the screen; the person's own words stay a bubble.
            maxWidth: mine ? '85%' : '100%',
            px: 2,
            py: 1.25,
            ...bubbleRadiusSx(mine),
            bgcolor: mine ? 'primary.main' : 'background.paper',
            color: mine ? 'primary.contrastText' : 'text.primary',
            border: mine ? 0 : 1,
            borderColor: 'divider',
          },
          riseInSx(mine),
        ]}
      >
        {mine ? (
          <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
            {message.content}
          </Typography>
        ) : (
          <>
            <ToolSteps calls={message.tool_calls} />
            <AssistantBody message={message} />
          </>
        )}
        {message.attachments.length > 0 && (
          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75, mt: message.content ? 1 : 0 }}>
            {message.attachments.map((file) => (
              <Chip key={file.url} size="small" icon={<AttachFileIcon />} label={file.name} sx={{ maxWidth: '100%' }} />
            ))}
          </Stack>
        )}
        {failed && !mine && (
          <Typography variant="body2" role="alert" sx={{ color: 'error.main', mt: message.content ? 1 : 0 }}>
            {t(errorKey(message.error_code))}
          </Typography>
        )}
        {message.status === 'STOPPED' && (
          <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mt: 0.75 }}>
            {t('askDuncit.stopped')}
          </Typography>
        )}
      </Box>
      {message.actions.map((action) => (
        <Box key={action.id} sx={{ width: '100%' }}>
          <ActionCard action={action} canRollback={canRollback} onDecide={onDecide} onRollback={onRollback} />
        </Box>
      ))}
      {!mine && done && message.content && <AnswerActions message={message} voice={voice} speaking={speaking} onRate={onRate} onSpeak={onSpeak} />}
      {!mine && message.knowledge_refs?.length ? (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('askDuncit.sources')}: {message.knowledge_refs.map((ref) => ref.title).join(' · ')}
        </Typography>
      ) : null}
    </Stack>
  );
}

export default memo(MessageBubble);
