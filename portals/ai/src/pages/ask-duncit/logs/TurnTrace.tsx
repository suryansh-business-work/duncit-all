import type { ReactNode } from 'react';
import { Box, Chip, Stack, Typography } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { repeatKeys } from '@duncit/utils';
import type { TurnDetail } from '../shared/accessTypes';
import { sourceKey } from '../shared/labels';

const STATUS_COLOR: Record<string, 'default' | 'success' | 'warning' | 'error'> = { OK: 'success', AWAITING_APPROVAL: 'warning', INVALID: 'warning', DENIED: 'error', ERROR: 'error', BLOCKED: 'error' };

function Section({ title, hint, children }: Readonly<{ title: string; hint?: string; children: ReactNode }>) {
  return (
    <Box component="section">
      <Typography variant="subtitle2" component="h3">
        {title}
      </Typography>
      {hint && (
        <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mb: 0.5 }}>
          {hint}
        </Typography>
      )}
      <Stack sx={{ gap: 0.75, mt: 0.5 }}>{children}</Stack>
    </Box>
  );
}

const Quiet = ({ children }: Readonly<{ children: ReactNode }>) => (
  <Typography variant="body2" sx={{ color: 'text.secondary' }}>
    {children}
  </Typography>
);

/** What the assistant ran, looked for, was told and proposed for one answer — why it said what it said. */
export default function TurnTrace({ detail }: Readonly<{ detail: TurnDetail }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const traced = detail.trace_context.length > 0;
  const callKeys = repeatKeys(detail.tool_calls.map((call) => call.name));
  const searchKeys = repeatKeys(detail.trace_searches.map((search) => search.query));
  return (
    <Stack sx={{ gap: 2.5 }}>
      <Section title={t('ai.askDuncit.turn.toolCalls')}>
        {detail.tool_calls.length === 0 && <Quiet>{t('ai.askDuncit.turn.noTools')}</Quiet>}
        {detail.tool_calls.map((call, i) => (
          <Stack key={callKeys[i]} direction="row" sx={{ flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
            <Chip size="small" color={STATUS_COLOR[call.status] ?? 'default'} label={call.status} />
            <Typography variant="body2">{call.title}</Typography>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {[call.name, call.risk, `${call.duration_ms} ms`, call.error_code].filter(Boolean).join(' · ')}
            </Typography>
          </Stack>
        ))}
      </Section>
      <Section title={t('ai.askDuncit.turn.searches')}>
        {detail.trace_searches.length === 0 && <Quiet>{t(traced ? 'ai.askDuncit.turn.noSearches' : 'ai.askDuncit.turn.noTrace')}</Quiet>}
        {detail.trace_searches.map((search, i) => (
          <Typography key={searchKeys[i]} variant="body2" sx={{ wordBreak: 'break-word' }}>
            {t('ai.askDuncit.turn.searchLine', { vars: { query: search.query, found: search.found.join(', ') || t('ai.askDuncit.turn.nothingFound') } })}
          </Typography>
        ))}
      </Section>
      <Section
        title={t('ai.askDuncit.turn.context')}
        hint={traced ? t('ai.askDuncit.turn.contextHint', { vars: { tools: detail.tools_available, rounds: detail.rounds } }) : undefined}
      >
        {!traced && <Quiet>{t('ai.askDuncit.turn.noTrace')}</Quiet>}
        <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75 }}>
          {detail.trace_context.map((part) => (
            <Chip key={part.key} size="small" variant="outlined" label={`${t(sourceKey(part.key))} · ${t('ai.askDuncit.turn.chars', { vars: { count: part.chars } })}`} />
          ))}
        </Stack>
      </Section>
      {detail.actions.length > 0 && (
        <Section title={t('ai.askDuncit.turn.actions')}>
          {detail.actions.map((action) => (
            <Typography key={action.id} variant="body2" sx={{ wordBreak: 'break-word' }}>
              {[action.tool_title, action.risk, action.status, action.args_preview, action.error_message].filter(Boolean).join(' · ')}
            </Typography>
          ))}
        </Section>
      )}
      <Section title={t('ai.askDuncit.events')}>
        {detail.events.map((event) => (
          <Typography key={event.id} variant="caption" sx={{ color: 'text.secondary', wordBreak: 'break-word' }}>
            {[formatDateTime(event.created_at), event.violation_kind ?? event.type, event.status, event.tool, event.error_message].filter(Boolean).join(' · ')}
          </Typography>
        ))}
      </Section>
    </Stack>
  );
}
