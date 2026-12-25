import { Avatar, Chip, Paper, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import LabeledProgress from '../../components/LabeledProgress';
import { formatCount, formatHours } from '../../lib/format';
import { initialsOf } from '../../lib/learning';
import type { LearningColleagueRow } from '../../lib/types';

export interface ColleagueCardProps {
  row: LearningColleagueRow;
  /** The last-active time in the admin-configured timezone and format. */
  formatWhen: (iso: string) => string;
  /** Leave the rank out: nobody has finished anything yet. */
  hideRank?: boolean;
}

/**
 * One colleague: rank, initials, name and email, a progress bar with
 * "52 of 138", hours and when they were last active. The row of the person
 * asking is highlighted and marked "You". A card on phones, a row from tablet up.
 */
export default function ColleagueCard({ row, formatWhen, hideRank = false }: Readonly<ColleagueCardProps>) {
  const { t } = useTranslation();
  const done = formatCount(row.videos_completed);
  const total = formatCount(row.videos_total);
  return (
    <Paper
      component="li"
      variant="outlined"
      aria-current={row.is_me ? 'true' : undefined}
      data-testid={`colleague-${row.user_id}`}
      sx={{
        listStyle: 'none',
        borderRadius: 2,
        p: 1.5,
        borderColor: row.is_me ? 'primary.main' : 'divider',
        bgcolor: row.is_me ? 'action.selected' : 'background.paper',
      }}
    >
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={{ xs: 1.5, md: 2 }} sx={{ alignItems: { md: 'center' } }}>
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', flex: { md: '0 0 32%' }, minWidth: 0 }}>
          {!hideRank && (
            <Typography variant="subtitle2" sx={{ minWidth: (theme) => theme.spacing(3), color: 'text.secondary' }} aria-label={t('learning.compare.rankLabel', { vars: { rank: row.rank } })}>
              {`#${row.rank}`}
            </Typography>
          )}
          <Avatar aria-hidden="true" sx={{ width: (theme) => theme.spacing(4.5), height: (theme) => theme.spacing(4.5), fontSize: 'body2.fontSize' }}>
            {initialsOf(row.name)}
          </Avatar>
          <Stack sx={{ minWidth: 0 }}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <Typography variant="subtitle2" noWrap>
                {row.name}
              </Typography>
              {row.is_me && <Chip size="small" color="primary" label={t('learning.compare.youChip')} />}
            </Stack>
            <Typography variant="caption" noWrap sx={{ color: 'text.secondary' }}>
              {row.email}
            </Typography>
          </Stack>
        </Stack>
        <Stack sx={{ flex: 1, minWidth: 0 }}>
          <LabeledProgress
            value={row.percent_complete}
            color={row.is_me ? 'success' : 'primary'}
            label={t('learning.team.progressLabel', { vars: { name: row.name, done, total } })}
            text={t('learning.compare.finished', { vars: { done, total } })}
          />
        </Stack>
        <Stack sx={{ flex: { md: '0 0 22%' } }}>
          <Typography variant="body2">{formatHours(row.hours_watched)}</Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {row.last_active_at ? t('learning.compare.lastActive', { vars: { when: formatWhen(row.last_active_at) } }) : t('learning.team.neverActive')}
          </Typography>
        </Stack>
      </Stack>
    </Paper>
  );
}
