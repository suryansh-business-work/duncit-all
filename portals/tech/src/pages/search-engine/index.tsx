import { useQuery } from '@apollo/client/react';
import { Alert, Box, Button, CircularProgress, Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import StatusTiles from './StatusTiles';
import IndexesTable from './IndexesTable';
import AttentionTables from './AttentionTables';
import { SynonymsForm } from './synonyms';
import { useSearchEngineActions } from './useSearchEngineActions';
import { SEARCH_ENGINE_OVERVIEW, type SearchEngineMode, type SearchEngineOverview } from './queries';

/**
 * Search Engine: whether OpenSearch is up, fast and in step with the database,
 * what needs attention, and the switches to rebuild an index, put the earlier one
 * back, or send every search back to MongoDB.
 */
export default function SearchEnginePage() {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery<{ searchEngineOverview: SearchEngineOverview }>(SEARCH_ENGINE_OVERVIEW, {
    fetchPolicy: 'cache-and-network',
    pollInterval: 30_000,
  });
  const overview = data?.searchEngineOverview;
  const actions = useSearchEngineActions(refetch);
  // The board's rows are new only when the server's numbers are.
  const version = overview ? `${overview.synced_at} ${overview.metrics.searches} ${overview.indexes.map((row) => `${row.state}${row.waiting}${row.live}`).join('')}` : '';

  return (
    <Stack spacing={3}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ justifyContent: 'space-between' }}>
        <Box>
          <Typography variant="h5" component="h1">{t('tech.searchEngine.title')}</Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>{t('tech.searchEngine.intro')}</Typography>
        </Box>
        <Button size="small" startIcon={<RefreshIcon />} onClick={() => refetch()} disabled={loading}>{t('tech.searchEngine.refresh')}</Button>
      </Stack>

      {error && (
        <Alert severity="error" action={<Button onClick={() => refetch()}>{t('tech.searchEngine.retry')}</Button>}>{t('tech.searchEngine.loadFailed')}</Alert>
      )}
      {!overview && loading && (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
          <CircularProgress aria-label={t('tech.searchEngine.loading')} />
        </Box>
      )}
      {overview && !overview.configured && <Alert severity="info">{t('tech.searchEngine.notConfigured')}</Alert>}
      {overview?.configured && (
        <>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ alignItems: { md: 'center' } }}>
            <ToggleButtonGroup
              size="small"
              exclusive
              value={overview.mode}
              disabled={actions.busy}
              aria-label={t('tech.searchEngine.modeLabel')}
              onChange={(_event, next: SearchEngineMode | null) => next && actions.setMode(next)}
            >
              <ToggleButton value="OPENSEARCH">{t('tech.searchEngine.modeOpenSearch')}</ToggleButton>
              <ToggleButton value="MONGO">{t('tech.searchEngine.modeMongo')}</ToggleButton>
            </ToggleButtonGroup>
            <DuncitButton size="small" variant="outlined" disabled={actions.busy} onClick={() => actions.rebuild()}>{t('tech.searchEngine.rebuildAll')}</DuncitButton>
            <DuncitButton size="small" variant="outlined" disabled={actions.busy || overview.failures.length === 0} onClick={actions.retryFailures}>
              {t('tech.searchEngine.retryFailures')}
            </DuncitButton>
          </Stack>
          {overview.mode === 'MONGO' && <Alert severity="warning">{t('tech.searchEngine.mongoNow')}</Alert>}
          <StatusTiles overview={overview} />
          <IndexesTable rows={overview.indexes} version={version} busy={actions.busy} onCompare={actions.compare} onRebuild={actions.rebuild} onRollBack={actions.rollBack} />
          <AttentionTables overview={overview} version={version} />
          <SynonymsForm groups={overview.synonyms} busy={actions.busy} onSubmit={actions.saveSynonyms} />
        </>
      )}
    </Stack>
  );
}
