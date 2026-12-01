import type { ReactNode } from 'react';
import { Alert, Box, Chip, Stack, Typography } from '@mui/material';
import AssistantIcon from '@mui/icons-material/Assistant';
import { DuncitButton } from '@duncit/buttons';
import { alertText, suggestionText } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import type { Bootstrap } from './queries';

interface BubblesProps {
  suggestions: Bootstrap['suggestions'];
  disabled: boolean;
  /** `wrap` fills the opening screen; `scroll` is one line above the box, so a conversation keeps its room. */
  layout: 'wrap' | 'scroll';
  onPick: (text: string) => void;
}

const LAYOUT_SX = {
  wrap: { flexWrap: 'wrap', justifyContent: 'center' },
  scroll: { flexWrap: 'nowrap', overflowX: 'auto', px: 2, scrollbarWidth: 'none', '&::-webkit-scrollbar': { display: 'none' } },
} as const;

/** "What can I do?", "Check my account health"… — server-chosen for this role and page. */
export function SuggestionBubbles({ suggestions, disabled, layout, onPick }: Readonly<BubblesProps>) {
  const { t } = useTranslation();
  if (!suggestions.length) return null;
  return (
    <Stack component="ul" direction="row" aria-label={t('askDuncit.suggestionsLabel')} sx={{ listStyle: 'none', m: 0, p: 0, gap: 1, ...LAYOUT_SX[layout] }}>
      {suggestions.map((s) => {
        const text = suggestionText(s, t);
        return (
          <Box component="li" key={s.id} sx={{ flexShrink: 0, maxWidth: '100%' }}>
            <Chip
              data-testid={`ask-duncit-suggestion-${s.id}`}
              label={text}
              variant="outlined"
              disabled={disabled}
              onClick={() => onPick(text)}
              sx={{ height: 'auto', minHeight: 44, maxWidth: '100%', '& .MuiChip-label': { whiteSpace: layout === 'wrap' ? 'normal' : 'nowrap', py: 0.75 } }}
            />
          </Box>
        );
      })}
    </Stack>
  );
}

interface AlertsProps {
  alerts: Bootstrap['alerts'];
  onAsk: (text: string) => void;
}

const SEVERITY = { CRITICAL: 'error', WARN: 'warning', INFO: 'info' } as const;

/** Proactive alerts above the conversation, each with a follow-up question. */
export function AlertsBar({ alerts, onAsk }: Readonly<AlertsProps>) {
  const { t } = useTranslation();
  if (!alerts.length) return null;
  return (
    <Stack sx={{ px: 2, pt: 1.5, gap: 1 }}>
      {alerts.map((alert) => (
        <Alert
          key={alert.id}
          severity={SEVERITY[alert.severity as keyof typeof SEVERITY] ?? 'info'}
          sx={{ alignItems: 'center' }}
          action={
            <DuncitButton size="small" color="inherit" onClick={() => onAsk(t(alert.prompt_key))}>
              {t('askDuncit.alerts.ask')}
            </DuncitButton>
          }
        >
          {alertText(alert, t)}
        </Alert>
      ))}
    </Stack>
  );
}

/** The empty conversation: a greeting that says what the assistant is for, with the questions to start from. */
export function EmptyState({ children }: Readonly<{ children?: ReactNode }>) {
  const { t } = useTranslation();
  return (
    <Stack sx={{ alignItems: 'center', textAlign: 'center', gap: 3, py: 2, maxWidth: 480, mx: 'auto' }}>
      <Stack sx={{ alignItems: 'center', gap: 1 }}>
        <AssistantIcon color="primary" fontSize="large" aria-hidden />
        <Typography variant="h6" component="p" sx={{ fontWeight: 700 }}>
          {t('askDuncit.empty.title')}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('askDuncit.empty.body')}
        </Typography>
      </Stack>
      {children}
      <Typography data-testid="ask-duncit-beta-hint" variant="caption" sx={{ color: 'text.secondary' }}>
        {t('askDuncit.betaHint')}
      </Typography>
    </Stack>
  );
}
