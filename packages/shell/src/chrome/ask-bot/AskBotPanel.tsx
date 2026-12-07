import { useCallback, useRef, type ReactNode } from 'react';
import { Alert, Box, CircularProgress, Paper, Stack, Tooltip, Typography } from '@mui/material';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import { useQuery } from '@apollo/client/react';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '../../i18n/useTranslation';
import { AppIcon } from '../AppIcon';
import { BotChat } from './BotChat';
import { unavailableText } from './BotList';
import { useBotCopy } from './bot-copy';
import { ASK_BOTS, type AskBotEntry } from './queries';

interface Props {
  botKey: string;
  /** Height of the panel; the thread scrolls inside it. */
  height?: number | string;
}

const centre = { display: 'grid', placeItems: 'center', flex: 1, p: 3 } as const;

/**
 * One Ask Bot conversation embedded in a page, for a page that is about what
 * the bot knows (Onboarding Questions carries the Onboarding AI).
 *
 * It reads the same bot list as the apps drawer, so a bot this person may not
 * use, or one that cannot answer right now, says why instead of offering a
 * composer that would only fail.
 */
export function AskBotPanel({ botKey, height = 560 }: Readonly<Props>) {
  const { t } = useTranslation();
  const copy = useBotCopy()(botKey);
  const restartRef = useRef<(() => void) | null>(null);
  const registerRestart = useCallback((restart: () => void) => {
    restartRef.current = restart;
  }, []);
  const { data, loading, error } = useQuery<{ askBots: AskBotEntry[] }>(ASK_BOTS, {
    fetchPolicy: 'cache-and-network',
  });

  const bot = data?.askBots.find((entry) => entry.key === botKey);

  let body: ReactNode;
  if (loading && !data) {
    body = (
      <Box sx={centre}>
        <CircularProgress size={24} aria-label={t('shell.askBot.thinking')} />
      </Box>
    );
  } else if ((error && !data) || !bot || !copy) {
    body = (
      <Alert severity="error" sx={{ m: 2 }}>
        {t('shell.askBot.loadError')}
      </Alert>
    );
  } else if (bot.is_available) {
    body = <BotChat botKey={botKey} copy={copy} onRegisterRestart={registerRestart} focusOnOpen={false} />;
  } else {
    body = (
      <Alert severity="info" sx={{ m: 2 }} data-testid="ask-bot-panel-unavailable">
        {unavailableText(bot, copy.description, t)}
      </Alert>
    );
  }

  return (
    <Paper
      variant="outlined"
      component="section"
      aria-label={copy?.name ?? t('shell.askBot.title')}
      data-testid="ask-bot-panel"
      sx={{ display: 'flex', flexDirection: 'column', height, minHeight: 0 }}
    >
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', px: 2, py: 1.25, borderBottom: 1, borderColor: 'divider' }}>
        <AppIcon name={bot?.icon ?? 'hub'} fontSize="small" color="primary" />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="subtitle1" component="h2" noWrap sx={{ fontWeight: 600 }}>
            {copy?.name ?? t('shell.askBot.title')}
          </Typography>
          {copy && (
            <Typography variant="caption" component="p" sx={{ color: 'text.secondary' }}>
              {copy.description}
            </Typography>
          )}
        </Box>
        {bot?.is_available && (
          <Tooltip title={t('shell.askBot.restart')}>
            <DuncitIconButton
              size="small"
              onClick={() => restartRef.current?.()}
              aria-label={t('shell.askBot.restart')}
              data-testid="ask-bot-panel-restart"
            >
              <RestartAltIcon fontSize="small" />
            </DuncitIconButton>
          </Tooltip>
        )}
      </Stack>
      {body}
    </Paper>
  );
}
