import { useEffect, useRef } from 'react';
import { Alert, Box, Chip, CircularProgress, Stack, Typography } from '@mui/material';
import { useTranslation } from '../../i18n/useTranslation';
import { BotBubble } from './BotBubble';
import { BotComposer } from './BotComposer';
import type { BotCopy } from './bot-copy';
import { useAskBot } from './useAskBot';

interface Props {
  botKey: string;
  copy: BotCopy;
  /** Raised so the header can offer "Start over" beside the back button. */
  onRegisterRestart?: (restart: () => void) => void;
  /**
   * Focus the composer on open: right inside the dialog the person just opened
   * (WCAG 2.4.3), wrong on a page, where it would pull focus away from the page.
   */
  focusOnOpen?: boolean;
}

/**
 * The conversation with one bot: the thread, the suggestions and the composer.
 *
 * Nothing is persisted. Someone asks where a screen is, opens it and is gone —
 * a transcript would only be one more thing to clear.
 */
export function BotChat({ botKey, copy, onRegisterRestart, focusOnOpen = true }: Readonly<Props>) {
  const { t } = useTranslation();
  const { messages, followups, error, loading, send, restart, dismissError } = useAskBot(botKey);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    onRegisterRestart?.(restart);
  }, [onRegisterRestart, restart]);

  useEffect(() => {
    // Optional call: jsdom has the element but not the method.
    endRef.current?.scrollIntoView?.({ block: 'end', behavior: 'smooth' });
  }, [messages, loading]);

  return (
    <Stack sx={{ flex: 1, minHeight: 0 }}>
      <Stack spacing={1.25} sx={{ flex: 1, overflowY: 'auto', overscrollBehavior: 'contain', px: 2, py: 1.5 }}>
        <Typography variant="body2" sx={{
          color: "text.secondary"
        }}>
          {copy.greeting}
        </Typography>

        {messages.length === 0 && (
          <Box>
            <Typography variant="caption" sx={{
              color: "text.secondary"
            }}>
              {t('shell.askBot.tryAsking')}
            </Typography>
            <Stack spacing={0.75} sx={{ mt: 0.75, alignItems: 'flex-start' }}>
              {copy.starters.map((starter) => (
                <Chip key={starter} label={starter} size="small" variant="outlined" onClick={() => send(starter)} />
              ))}
            </Stack>
          </Box>
        )}

        {messages.map((message) => (
          <BotBubble key={message.id} message={message} />
        ))}

        {loading && (
          <Stack
            direction="row"
            spacing={1}
            sx={{
              alignItems: "center",
              color: 'text.secondary'
            }}>
            <CircularProgress size={14} />
            <Typography variant="caption">{t('shell.askBot.thinking')}</Typography>
          </Stack>
        )}

        {!loading && followups.length > 0 && (
          <Box>
            <Typography variant="caption" sx={{
              color: "text.secondary"
            }}>
              {t('shell.askBot.thenAsk')}
            </Typography>
            <Stack spacing={0.75} sx={{ mt: 0.75, alignItems: 'flex-start' }}>
              {followups.map((followup) => (
                <Chip key={followup} label={followup} size="small" variant="outlined" onClick={() => send(followup)} />
              ))}
            </Stack>
          </Box>
        )}

        {error && (
          <Alert severity="error" onClose={dismissError}>
            {t('shell.askBot.answerError')}
          </Alert>
        )}
        <div ref={endRef} />
      </Stack>

      <BotComposer placeholder={copy.placeholder} loading={loading} onAsk={send} focusOnOpen={focusOnOpen} />
    </Stack>
  );
}
