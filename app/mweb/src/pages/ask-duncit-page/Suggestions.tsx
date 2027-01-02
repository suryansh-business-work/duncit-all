import type { ReactNode } from 'react';
import { Alert, Box, Chip, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { alertText, suggestionText, type AskOrbState } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { RISE_IN_SX } from '../../components/motion/riseChildren';
import AskOrb from './AskOrb';
import type { Bootstrap } from './queries';
import { AIRY } from '../../components/ui-standard/layout';

interface BubblesProps {
  suggestions: Bootstrap['suggestions'];
  disabled: boolean;
  /** `wrap` fills the opening screen; `scroll` is one line above the box, so a conversation keeps its room. */
  layout: 'wrap' | 'scroll';
  onPick: (text: string) => void;
}

const LAYOUT_SX = {
  wrap: { flexWrap: 'wrap', justifyContent: 'center' },
  scroll: { flexWrap: 'nowrap', overflowX: 'auto', px: AIRY.gutter, scrollbarWidth: 'none', '&::-webkit-scrollbar': { display: 'none' } },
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
              disabled={disabled}
              onClick={() => onPick(text)}
              sx={{ height: 'auto', minHeight: 40, maxWidth: '100%', borderRadius: '22px', bgcolor: 'background.paper', fontWeight: 600, '& .MuiChip-label': { whiteSpace: layout === 'wrap' ? 'normal' : 'nowrap', py: 0.75 } }}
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
    <Stack sx={{ px: AIRY.gutter, pt: 1.5, gap: 1 }}>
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

/** The empty conversation: who it is, a greeting by name, and the questions to start from. */
export function EmptyState({ name, orb, children }: Readonly<{ name?: string | null; orb?: AskOrbState; children?: ReactNode }>) {
  const { t } = useTranslation();
  return (
    <Stack sx={{ alignItems: 'center', textAlign: 'center', gap: 2, py: 2, width: '100%', maxWidth: 480, mx: 'auto', ...RISE_IN_SX }}>
      <AskOrb state={orb} />
      <Stack sx={{ alignItems: 'center', gap: 1, px: 1 }}>
        <Typography variant="h5" component="p" sx={{ fontWeight: 700 }}>
          {name ? t('askDuncit.empty.greeting', { vars: { name } }) : t('askDuncit.empty.greetingAnon')}
          <Box component="span" sx={{ display: 'block', color: 'primary.main' }}>
            {t('askDuncit.empty.ask')}
          </Box>
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('askDuncit.empty.lead')}
        </Typography>
      </Stack>
      {children}
      <Typography data-testid="ask-duncit-beta-hint" variant="caption" sx={{ color: 'text.secondary' }}>
        {t('askDuncit.betaHint')}
      </Typography>
    </Stack>
  );
}
