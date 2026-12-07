import { useState } from 'react';
import { Box, Stack, TextField } from '@mui/material';
import { ChatMicButton, ChatSendButton, ChatVoiceStrip, useChatVoice } from '../../chat-voice';

interface Props {
  placeholder: string;
  /** An answer is on its way: the send circle spins and nothing more is sent. */
  loading: boolean;
  /** Sends one question; ignored while an answer is on its way. */
  onAsk: (text: string) => void;
  /** Focus the box on open (inside the dialog, never on a page). */
  focusOnOpen: boolean;
}

/**
 * The Ask Bot composer: typed or spoken, with the same microphone and round
 * Send as Duncit Intel. Spoken words are asked at once, and wait in the box
 * instead while the bot is still answering.
 */
export function BotComposer({ placeholder, loading, onAsk, focusOnOpen }: Readonly<Props>) {
  const [draft, setDraft] = useState('');

  const ask = (text: string) => {
    setDraft('');
    onAsk(text);
  };

  const sendSpoken = (spoken: string) => {
    if (loading) {
      setDraft(spoken);
      return;
    }
    onAsk(spoken);
  };
  const voice = useChatVoice({ text: draft, setText: setDraft, send: sendSpoken });

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (loading) return;
    ask(draft);
  };

  return (
    <Box component="form" onSubmit={submit} sx={{ px: 2, py: 1.5, borderTop: 1, borderColor: 'divider' }}>
      <ChatVoiceStrip voice={voice} />
      <Stack direction="row" sx={{ alignItems: 'center', gap: 0.75 }}>
        {/* Hidden, not removed, while speaking: what was typed stays, with its caret. */}
        <Box sx={{ flex: 1, minWidth: 0, display: voice.speaking ? 'none' : 'block' }}>
          <TextField
            fullWidth
            size="small"
            // eslint-disable-next-line jsx-a11y/no-autofocus -- only inside the dialog the user just opened (WCAG 2.4.3)
            autoFocus={focusOnOpen}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={placeholder}
            slotProps={{ htmlInput: { 'aria-label': placeholder, 'data-testid': 'ask-bot-composer' } }}
          />
        </Box>
        <Stack direction="row" sx={{ ml: 'auto', alignItems: 'center', gap: 0.75 }}>
          <ChatMicButton voice={voice} disabled={voice.speaking} />
          <ChatSendButton canSend={Boolean(draft.trim()) && !voice.speaking} sending={loading} testId="ask-bot-send" />
        </Stack>
      </Stack>
    </Box>
  );
}
