import { useEffect, useRef, useState } from 'react';
import { Box, Stack, TextField } from '@mui/material';
import { AttachmentUploadField, ATTACHMENT_ACCEPT_ALL } from '@duncit/media-picker';
import { ChatMicButton, ChatSendButton, ChatVoiceStrip, useChatVoice, useTranslation } from '@duncit/shell';

interface Props {
  text: string;
  attachments: string[];
  sending: boolean;
  onText: (v: string) => void;
  onAttachments: (v: string[]) => void;
  onSend: () => void;
  onTyping?: () => void;
}

/** Message composer — text + attachments, the mic and the round send (Enter submits). Signals
 * typing (throttled) so the user sees the "Support is typing…" indicator. */
export default function ChatComposer({ text, attachments, sending, onText, onAttachments, onSend, onTyping }: Readonly<Props>) {
  const { t } = useTranslation();
  const lastTyping = useRef(0);
  // Spoken words to send once the page holds them: the page sends what its own state holds.
  const [queued, setQueued] = useState<string | null>(null);
  const handleChange = (value: string) => {
    onText(value);
    const now = Date.now();
    if (onTyping && now - lastTyping.current > 1500) {
      lastTyping.current = now;
      onTyping();
    }
  };

  useEffect(() => {
    if (queued === null || text !== queued) return;
    setQueued(null);
    onSend();
  }, [queued, text, onSend]);

  /** Spoken words go out at once; while a message is on its way they wait in the box. */
  const sendSpoken = (spoken: string) => {
    onText(spoken);
    if (!sending) setQueued(spoken);
  };
  const voice = useChatVoice({ text, setText: (next) => onText(typeof next === 'function' ? next(text) : next), send: sendSpoken });
  const canSend = !sending && !voice.speaking && (Boolean(text.trim()) || attachments.length > 0);

  return (
    <Stack spacing={1} sx={{ px: 2.5, py: 1.5, borderTop: 1, borderColor: 'divider', bgcolor: 'background.paper' }}>
      <AttachmentUploadField
        value={attachments}
        onChange={onAttachments}
        folder="/support/chat"
        label={t('support.chat.attach')}
        max={3}
        accept={ATTACHMENT_ACCEPT_ALL}
        allowDocuments
      />
      <ChatVoiceStrip voice={voice} />
      <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-end' }}>
        {/* Hidden, not removed, while speaking: what was typed stays. */}
        <Box sx={{ flex: 1, minWidth: 0, display: voice.speaking ? 'none' : 'block' }}>
          <TextField
            size="small"
            fullWidth
            multiline
            maxRows={4}
            placeholder={t('support.chat.placeholder')}
            slotProps={{ htmlInput: { 'aria-label': t('support.chat.placeholder'), 'data-testid': 'live-chat-composer-input' } }}
            value={text}
            onChange={(e) => handleChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                onSend();
              }
            }}
          />
        </Box>
        <ChatMicButton voice={voice} disabled={voice.speaking} />
        <ChatSendButton canSend={canSend} sending={sending} onClick={onSend} testId="live-chat-send" />
      </Stack>
    </Stack>
  );
}
