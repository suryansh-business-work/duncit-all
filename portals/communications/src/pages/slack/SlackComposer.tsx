import { useState, type KeyboardEvent } from 'react';
import { useMutation } from '@apollo/client/react';
import { Box, Stack, TextField, Tooltip } from '@mui/material';
import CodeIcon from '@mui/icons-material/Code';
import { DuncitIconButton } from '@duncit/buttons';
import { ChatMicButton, ChatSendButton, ChatVoiceStrip, useChatVoice, useTranslation } from '@duncit/shell';
import { notifyError } from '@duncit/dialogs';
import { SEND_SLACK_MESSAGE } from './queries';

interface Props {
  channelId: string;
  /** Pull the new message into the pane the moment Slack accepts it. */
  onSent: () => void;
}

/**
 * The send half of the conversation. Enter sends, Shift+Enter makes a newline —
 * the convention every chat client shares, so anything else feels broken.
 *
 * Block Kit stays available behind a toggle: it is how this page's messages are
 * actually composed in code, and dropping it would remove the only place to try
 * a payload before shipping it.
 */
export default function SlackComposer({ channelId, onSent }: Readonly<Props>) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const [blocks, setBlocks] = useState('');
  const [showBlocks, setShowBlocks] = useState(false);
  const [send, { loading }] = useMutation<any>(SEND_SLACK_MESSAGE);

  const canSend = Boolean(channelId) && !loading && (text.trim() !== '' || blocks.trim() !== '');

  /** Sends the box, or the words just spoken when they are given. */
  const onSend = async (spoken?: string) => {
    const words = spoken ?? text;
    if (!channelId || loading || (words.trim() === '' && blocks.trim() === '')) return;
    try {
      await send({
        variables: {
          input: {
            channel: channelId,
            text: words.trim() || undefined,
            blocks_json: blocks.trim() || undefined,
          },
        },
      });
      setText('');
      setBlocks('');
      onSent();
    } catch (err) {
      // The server names the Slack error and the missing scope, so the raw
      // message is the actionable text.
      notifyError(err instanceof Error ? err.message : String(err));
      if (spoken !== undefined) setText(spoken);
    }
  };

  /** Spoken words go out at once; while a message is on its way they wait in the box. */
  const sendSpoken = (spoken: string) => {
    if (loading) {
      setText(spoken);
      return;
    }
    onSend(spoken).catch(() => undefined);
  };
  const voice = useChatVoice({ text, setText, send: sendSpoken });

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Enter' || e.shiftKey) return;
    e.preventDefault();
    onSend().catch(() => undefined);
  };

  return (
    <Box sx={{ px: 2, py: 1.5, borderTop: 1, borderColor: 'divider' }}>
      <ChatVoiceStrip voice={voice} />
      <Stack direction="row" spacing={1} sx={{
        alignItems: "flex-end"
      }}>
        <TextField
          fullWidth
          size="small"
          multiline
          maxRows={6}
          sx={{ display: voice.speaking ? 'none' : undefined }}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={t('tech.slack.composerPlaceholder')}
          slotProps={{ htmlInput: { 'aria-label': t('tech.slack.composerPlaceholder'), 'data-testid': 'slack-composer-input' } }}
        />
        <Tooltip title={t('tech.slack.blockKitToggle')}>
          <DuncitIconButton
            size="small"
            color={showBlocks ? 'primary' : 'default'}
            aria-label={t('tech.slack.blockKitToggle')}
            aria-pressed={showBlocks}
            data-testid="slack-composer-blocks-toggle"
            onClick={() => setShowBlocks((open) => !open)}
          >
            <CodeIcon fontSize="small" />
          </DuncitIconButton>
        </Tooltip>
        <ChatMicButton voice={voice} disabled={voice.speaking} />
        <ChatSendButton canSend={canSend && !voice.speaking} sending={loading} onClick={() => onSend().catch(() => undefined)} testId="slack-composer-send" />
      </Stack>
      {showBlocks && (
        <TextField
          fullWidth
          size="small"
          multiline
          minRows={2}
          sx={{ mt: 1 }}
          value={blocks}
          onChange={(e) => setBlocks(e.target.value)}
          label={t('tech.slack.blockKitLabel')}
          placeholder='[{"type":"section","text":{"type":"mrkdwn","text":"*Hi*"}}]'
        />
      )}
    </Box>
  );
}
