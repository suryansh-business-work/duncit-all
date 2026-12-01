import { useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { Box, Button, Chip, Stack, Typography } from '@mui/material';
import type { WebsiteExperienceCalendarEntry } from '@duncit/gql-types';
import { useTranslation } from '@duncit/app-settings';
import { dayNumber, dayTitle } from '../../social-accounts-page/publish/calendar-grid';
import { siteNames, STATUS_COLORS, STATUS_LABEL } from '../copy/words';
import { recordPath } from '../paths';
import { entryKey } from './calendar';

type Entry = WebsiteExperienceCalendarEntry;

interface Props {
  day: string;
  today: string;
  inMonth: boolean;
  entries: readonly Entry[];
  /** Where a record opens. */
  path: string;
}

/** How many entries a day shows before it folds the rest away. */
const VISIBLE = 3;

/** One entry, opening its record. */
export function EntryLink({ entry, path }: Readonly<{ entry: Entry; path: string }>) {
  const { t } = useTranslation();
  const vars = { name: entry.name, status: t(STATUS_LABEL[entry.status]), sites: siteNames(t, entry.sites) };
  return (
    <Chip
      size="small"
      clickable
      component={RouterLink}
      to={recordPath(path, entry.id)}
      color={STATUS_COLORS[entry.status]}
      variant="outlined"
      label={entry.name}
      aria-label={t('marketing.websiteExperience.calendar.entry', { vars })}
      sx={{ maxWidth: '100%', justifyContent: 'flex-start' }}
    />
  );
}

/** One day: its date and everything that shows on it. */
export default function CalendarDay({ day, today, inMonth, entries, path }: Readonly<Props>) {
  const { t } = useTranslation();
  const [all, setAll] = useState(false);
  const shown = all ? entries : entries.slice(0, VISIBLE);
  const hidden = entries.length - shown.length;
  const isToday = day === today;

  return (
    <Box
      role="cell"
      aria-label={dayTitle(day)}
      aria-current={isToday ? 'date' : undefined}
      data-testid={`calendar-${day}`}
      sx={{ minHeight: 112, minWidth: 0, p: 0.75, borderRight: 1, borderBottom: 1, borderColor: 'divider', bgcolor: inMonth ? 'background.paper' : 'action.hover' }}
    >
      <Typography variant="caption" component="div" sx={{ mb: 0.5, fontWeight: isToday ? 700 : 500, color: isToday ? 'primary.main' : 'text.secondary' }}>
        {dayNumber(day)}
      </Typography>
      <Stack spacing={0.5} sx={{ alignItems: 'flex-start' }}>
        {shown.map((entry) => (
          <EntryLink key={entryKey(entry)} entry={entry} path={path} />
        ))}
        {hidden > 0 && (
          <Button size="small" onClick={() => setAll(true)}>
            {t('marketing.social.moreItems', { count: hidden })}
          </Button>
        )}
      </Stack>
    </Box>
  );
}
