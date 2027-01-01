import { memo } from 'react';
import { Box, Chip, Stack, Typography } from '@mui/material';
import AttachFileIcon from '@mui/icons-material/AttachFile';
import { askOrbAnswerState, errorKey, runningToolTitle } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { bubbleRadiusSx } from '../support-chat/calmStyles';
import ActionCard from './ActionCard';
import AssistantAvatar from './AssistantAvatar';
import AssistantBody from './AssistantBody';
import AnswerActions from './AnswerActions';
import { riseInSx } from './askMotion';
import ToolSteps from './ToolSteps';
import type { Message } from './queries';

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

function Attachments({ message }: Readonly<{ message: Message }>) {
  if (!message.attachments.length) return null;
  return (
    <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75, mt: message.content ? 1 : 0 }}>
      {message.attachments.map((file) => (
        <Chip key={file.url} size="small" icon={<AttachFileIcon />} label={file.name} sx={{ maxWidth: '100%' }} />
      ))}
    </Stack>
  );
}

/** The person's own words: a bubble in the brand colour, to the right. */
function OwnBubble({ message }: Readonly<{ message: Message }>) {
  return (
    <Box sx={[{ maxWidth: '85%', px: 2, py: 1.25, ...bubbleRadiusSx(true), bgcolor: 'primary.main', color: 'primary.contrastText' }, riseInSx(true)]}>
      <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
        {message.content}
      </Typography>
      <Attachments message={message} />
    </Box>
  );
}

/** The assistant's answer: its picture, then one card holding the steps, the words and what can be done with them. */
function AnswerCard({ message, voice, speaking, onRate, onSpeak }: Readonly<Pick<Props, 'message' | 'voice' | 'speaking' | 'onRate' | 'onSpeak'>>) {
  const { t } = useTranslation();
  const done = message.status === 'COMPLETE' || message.status === 'STOPPED';
  const failed = message.status === 'FAILED' || Boolean(message.error_code);
  const orb = askOrbAnswerState({
    streaming: message.status === 'STREAMING',
    hasText: Boolean(message.content),
    runningStep: Boolean(runningToolTitle(message.tool_calls)),
    speaking,
  });
  return (
    <Stack direction="row" sx={[{ gap: 1, alignItems: 'flex-start', width: '100%' }, riseInSx(false)]}>
      <AssistantAvatar state={orb} />
      <Box data-testid="ask-duncit-answer" sx={{ flex: 1, minWidth: 0, p: 1.75, borderRadius: '6px 20px 20px 20px', bgcolor: 'background.paper' }}>
        <ToolSteps calls={message.tool_calls} />
        <AssistantBody message={message} />
        <Attachments message={message} />
        {failed && (
          <Typography variant="body2" role="alert" sx={{ color: 'error.main', mt: message.content ? 1 : 0 }}>
            {t(errorKey(message.error_code))}
          </Typography>
        )}
        {message.status === 'STOPPED' && (
          <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mt: 0.75 }}>
            {t('askDuncit.stopped')}
          </Typography>
        )}
        {message.knowledge_refs?.length ? (
          <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mt: 1 }}>
            {t('askDuncit.sources')}: {message.knowledge_refs.map((ref) => ref.title).join(' · ')}
          </Typography>
        ) : null}
        {done && message.content && (
          <Box sx={{ mt: 1 }}>
            <AnswerActions message={message} voice={voice} speaking={speaking} onRate={onRate} onSpeak={onSpeak} />
          </Box>
        )}
      </Box>
    </Stack>
  );
}

function MessageBubble({ message, canRollback, voice, speaking, onDecide, onRollback, onRate, onSpeak }: Readonly<Props>) {
  const mine = message.role === 'user';
  return (
    <Stack sx={{ alignItems: mine ? 'flex-end' : 'flex-start', gap: 1 }} data-testid={`ask-duncit-message-${message.role}`}>
      {mine ? <OwnBubble message={message} /> : <AnswerCard message={message} voice={voice} speaking={speaking} onRate={onRate} onSpeak={onSpeak} />}
      {message.actions.map((action) => (
        // Lined up with the answer card, past the assistant's picture.
        <Box key={action.id} sx={{ alignSelf: 'stretch', pl: 5 }}>
          <ActionCard action={action} canRollback={canRollback} onDecide={onDecide} onRollback={onRollback} />
        </Box>
      ))}
    </Stack>
  );
}

export default memo(MessageBubble);
