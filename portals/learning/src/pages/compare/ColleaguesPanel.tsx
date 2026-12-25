import { useState } from 'react';
import { Alert, Box, Button, InputAdornment, Pagination, Skeleton, Stack, TextField, Typography } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { useDateFormat } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { useDebouncedValue } from '@duncit/ui';
import { SEARCH_DEBOUNCE_MS } from '../../lib/learning';
import ColleagueCard from './ColleagueCard';
import CompareSummary from './CompareSummary';
import { COLLEAGUES_PAGE_SIZE, hasRanking, useColleagues } from './useColleagues';

/**
 * Compare with your colleagues: your bar against the team's average, then the
 * people who may watch the same training, ranked, with a search and pages.
 * `portal` null compares across every console the person may watch.
 */
export default function ColleaguesPanel({ portal }: Readonly<{ portal: string | null }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const [text, setText] = useState('');
  const [page, setPage] = useState(1);
  const search = useDebouncedValue(text.trim(), SEARCH_DEBOUNCE_MS);
  const state = useColleagues(portal, search, page);
  const data = state.page;

  if (state.loading) return <Skeleton variant="rounded" height={240} role="status" aria-label={t('learning.compare.loading')} />;
  if (state.error || !data) {
    return (
      <Alert severity="error" action={<Button color="inherit" size="small" onClick={state.retry}>{t('mweb.tutorials.retry')}</Button>}>
        {t('learning.compare.loadFailed')}
      </Alert>
    );
  }
  const pages = Math.max(1, Math.ceil(data.total / COLLEAGUES_PAGE_SIZE));
  return (
    <Stack spacing={2} aria-busy={state.refreshing} data-testid="colleagues-panel">
      <CompareSummary page={data} />
      <TextField
        type="search"
        size="small"
        label={t('learning.compare.search')}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setPage(1);
        }}
        slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> } }}
      />
      {data.rows.length === 0 ? (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {search ? t('learning.compare.emptySearch', { vars: { search } }) : t('learning.compare.empty')}
        </Typography>
      ) : (
        <Box component="ol" aria-label={t('learning.compare.listLabel')} sx={{ m: 0, p: 0, display: 'grid', gap: 1 }}>
          {data.rows.map((row) => (
            <ColleagueCard key={row.user_id} row={row} formatWhen={formatDateTime} hideRank={!hasRanking(data)} />
          ))}
        </Box>
      )}
      {pages > 1 && (
        <Pagination
          count={pages}
          page={page}
          onChange={(_event, next) => setPage(next)}
          siblingCount={0}
          sx={{ alignSelf: 'center' }}
          aria-label={t('learning.compare.pages')}
        />
      )}
    </Stack>
  );
}
