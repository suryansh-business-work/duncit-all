import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Box, Button, Card, CardActionArea, CardContent, Pagination, Skeleton, Stack, TextField, Typography } from '@mui/material';
import { fireAndForget } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { useDebouncedValue } from '@duncit/ui';
import FlagChips from '../../components/FlagChips';
import LabeledProgress from '../../components/LabeledProgress';
import { formatCount, formatHours } from '../../lib/format';
import { LEARNING_PORTAL_LOGGER, roleName, SEARCH_DEBOUNCE_MS } from '../../lib/learning';
import { LEARNING_TEAM_OVERVIEW } from '../../lib/queries';
import type { LearningTeamData, LearningTeamRow } from '../../lib/types';

const PAGE_SIZE = 10;

export interface TeamCardsProps {
  portal: string | null;
  from: string;
  to: string;
  formatWhen: (iso: string) => string;
  onOpen: (userId: string) => void;
}

function TeamCard({ row, formatWhen, onOpen }: Readonly<{ row: LearningTeamRow; formatWhen: TeamCardsProps['formatWhen']; onOpen: TeamCardsProps['onOpen'] }>) {
  const { t } = useTranslation();
  const done = formatCount(row.videos_completed);
  const total = formatCount(row.videos_total);
  const lastActive = row.last_active_at ? t('learning.compare.lastActive', { vars: { when: formatWhen(row.last_active_at) } }) : t('learning.team.neverActive');
  return (
    <Card component="li" variant="outlined" sx={{ borderRadius: 2 }}>
      <CardActionArea onClick={() => onOpen(row.user_id)}>
        <CardContent>
          <Stack spacing={0.75}>
            <Typography variant="subtitle2">{row.name}</Typography>
            <LabeledProgress
              value={row.percent_complete}
              label={t('learning.team.progressLabel', { vars: { name: row.name, done, total } })}
              text={t('learning.team.progressText', { vars: { done, total } })}
            />
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {[row.roles.map(roleName).join(', '), formatHours(row.hours_watched), lastActive].filter(Boolean).join(' · ')}
            </Typography>
            <FlagChips flags={row.flags} />
          </Stack>
        </CardContent>
      </CardActionArea>
    </Card>
  );
}

/** The team on a narrow screen: search, one card per person (progress first) and pages. */
export default function TeamCards({ portal, from, to, formatWhen, onOpen }: Readonly<TeamCardsProps>) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const [page, setPage] = useState(1);
  const search = useDebouncedValue(text.trim(), SEARCH_DEBOUNCE_MS);
  const { data, previousData, error, refetch } = useQuery<LearningTeamData>(LEARNING_TEAM_OVERVIEW, {
    variables: { portal, from, to, search: search || null, page, page_size: PAGE_SIZE },
  });
  const shown = (data ?? previousData)?.learningTeamOverview;

  const body = () => {
    if (error) {
      return (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={() => fireAndForget(refetch(), LEARNING_PORTAL_LOGGER, 'LearningTeam', 'retry')}>
              {t('mweb.tutorials.retry')}
            </Button>
          }
        >
          {t('learning.team.loadFailed')}
        </Alert>
      );
    }
    if (!shown) return <Skeleton variant="rounded" height={240} role="status" aria-label={t('learning.report.loading')} />;
    if (shown.rows.length === 0) return <Alert severity="info">{t('learning.team.empty')}</Alert>;
    const pages = Math.ceil(shown.total / PAGE_SIZE);
    return (
      <>
        <Box component="ul" aria-label={t('learning.team.title')} sx={{ m: 0, p: 0, listStyle: 'none', display: 'grid', gap: 1 }}>
          {shown.rows.map((row) => (
            <TeamCard key={row.user_id} row={row} formatWhen={formatWhen} onOpen={onOpen} />
          ))}
        </Box>
        {pages > 1 && <Pagination count={pages} page={page} onChange={(_event, next) => setPage(next)} siblingCount={0} sx={{ alignSelf: 'center' }} aria-label={t('learning.team.pages')} />}
      </>
    );
  };

  return (
    <Stack spacing={2}>
      <TextField
        type="search"
        size="small"
        label={t('learning.team.search')}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setPage(1);
        }}
      />
      {body()}
    </Stack>
  );
}
