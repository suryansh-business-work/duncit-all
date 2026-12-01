import { useMemo } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import TimelineIcon from '@mui/icons-material/Timeline';
import { EmptyState } from '@duncit/ui';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import { ACTOR_KEY, labelOf } from '../../../shared/labels';
import type { LiveEvent } from '../live/useLiveSession';

/** What came with an event, as `name: value`. It is data from a page: shown as text, never as markup. */
export const detailOf = (data: LiveEvent['data']): string =>
  Object.entries(data)
    .map(([name, value]) => `${name}: ${value}`)
    .join(' · ');

interface Props {
  events: readonly LiveEvent[];
  label: string;
  emptyTitle: string;
}

/** Live lines, newest first. Not announced one by one: a page can write dozens a second. */
export default function EventList({ events, label, emptyTitle }: Readonly<Props>) {
  const { t } = useTranslation();
  const newest = useMemo(() => [...events].reverse(), [events]);
  if (newest.length === 0) return <EmptyState compact icon={<TimelineIcon />} title={emptyTitle} body={t('simulator.activity.emptyBody')} />;
  return (
    <Box role="log" aria-live="off" aria-label={label} sx={{ maxHeight: '60vh', overflowY: 'auto' }}>
      <Stack component="ol" sx={{ listStyle: 'none', m: 0, p: 0, '& > li + li': { borderTop: 1, borderColor: 'divider' } }}>
        {newest.map((event) => (
          <Box component="li" key={event.seq} sx={{ py: 0.75 }}>
            <Typography variant="body2" sx={{ fontWeight: 600, wordBreak: 'break-word' }}>
              {event.type}
            </Typography>
            <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
              {t('simulator.activity.line', { vars: { at: formatDateTime(event.at), actor: labelOf(ACTOR_KEY, event.actor, t) } })}
            </Typography>
            <Typography variant="caption" sx={{ display: 'block', wordBreak: 'break-word' }}>
              {detailOf(event.data)}
            </Typography>
          </Box>
        ))}
      </Stack>
    </Box>
  );
}
