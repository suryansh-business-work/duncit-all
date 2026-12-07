import { useState } from 'react';
import { Box, Stack, TextField } from '@mui/material';
import { ChatMicButton, ChatSendButton, ChatVoiceStrip, useChatVoice, useTranslation } from '@duncit/shell';
import { fireAndForget, logs } from '@duncit/logs';

interface Props {
  busy: boolean;
  /** Resolves false when the question failed and should go back in the box. */
  onSend: (text: string) => Promise<boolean>;
}

/** The question box, its mic and the round Send. Enter sends, Shift+Enter adds a line. */
export default function AskAiComposer({ busy, onSend }: Readonly<Props>) {
  const { t } = useTranslation();
  const [input, setInput] = useState('');

  const deliver = async (raw: string) => {
    const text = raw.trim();
    if (!text || busy) return;
    setInput('');
    const ok = await onSend(text);
    if (!ok) setInput(text);
  };
  const send = () => fireAndForget(deliver(input), logs.portal.crm, 'AskAiComposer', 'send');

  /** Spoken words are asked at once; while an answer is on its way they wait in the box. */
  const sendSpoken = (spoken: string) => {
    if (busy) {
      setInput(spoken);
      return;
    }
    fireAndForget(deliver(spoken), logs.portal.crm, 'AskAiComposer', 'send');
  };
  const voice = useChatVoice({ text: input, setText: setInput, send: sendSpoken });

  return (
    <Box sx={{ flexShrink: 0, p: 1.5, borderTop: 1, borderColor: 'divider', bgcolor: 'background.paper' }}>
      <ChatVoiceStrip voice={voice} />
      <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-end' }}>
        {/* Hidden, not removed, while speaking: what was typed stays. */}
        <Box sx={{ flex: 1, minWidth: 0, display: voice.speaking ? 'none' : 'block' }}>
          <TextField
            size="small"
            fullWidth
            multiline
            maxRows={4}
            placeholder={t('crm.components.askAboutThisLead')}
            slotProps={{ htmlInput: { 'aria-label': t('crm.components.askAboutThisLead'), maxLength: 4000 } }}
            data-testid="crm-ask-ai-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
          />
        </Box>
        <ChatMicButton voice={voice} disabled={voice.speaking} />
        <ChatSendButton canSend={!busy && Boolean(input.trim()) && !voice.speaking} sending={busy} onClick={send} testId="crm-ask-ai-send" />
      </Stack>
    </Box>
  );
}
