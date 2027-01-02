import { useMemo, useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { spacing } from '@duncit/auth-tokens';
import {
  Alert,
  Box,
  InputAdornment,
  Link,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import HistoryIcon from '@mui/icons-material/History';
import SearchIcon from '@mui/icons-material/Search';
import {
  MY_POD_MEMBERSHIPS,
  POD_HISTORY_CATEGORIES,
  type PodHistoryCategory,
  type PodHistoryItem,
} from './queries';
import { applyPodHistory, DEFAULT_POD_HISTORY_FILTERS, type PodHistoryFilters } from './podHistoryFilter';
import PodHistoryToolbar from './PodHistoryToolbar';
import { VENUE_FEEDBACK_HISTORY_PATH } from '../venue-feedback/paths';
import TipsLoader from '../../components/TipsLoader';
import { parseApiError } from '../../utils/parseApiError';
import PodHistoryListCard from './PodHistoryListCard';
import { useTranslation } from '../../i18n/useTranslation';

/** The pill search field over the list. */
const searchSx = {
  '& .MuiOutlinedInput-root': {
    minHeight: 48,
    borderRadius: 999,
    bgcolor: 'background.paper',
    '& fieldset': { borderColor: 'var(--duncit-card-border)' },
  },
};

/** One icon on a soft disc and one short line — the page's empty states. */
function EmptyLine({ text, testId }: Readonly<{ text: string; testId: string }>) {
  return (
    <Stack spacing={1.5} data-testid={testId} sx={{ alignItems: 'center', py: 6, textAlign: 'center' }}>
      <Box sx={{ width: 72, height: 72, borderRadius: '50%', bgcolor: 'action.hover', display: 'grid', placeItems: 'center' }}>
        <HistoryIcon sx={{ fontSize: 40, color: 'text.secondary' }} />
      </Box>
      <Typography sx={{ fontWeight: 600 }}>{text}</Typography>
    </Stack>
  );
}

export default function PodHistoryPage() {
  const { data, loading, error } = useQuery<{ myPodMemberships: PodHistoryItem[] }>(MY_POD_MEMBERSHIPS, {
    fetchPolicy: 'cache-and-network',
  });
  const { data: catData } = useQuery<{ categories: PodHistoryCategory[] }>(POD_HISTORY_CATEGORIES, {
    fetchPolicy: 'cache-first',
  });
  const [filters, setFilters] = useState<PodHistoryFilters>(DEFAULT_POD_HISTORY_FILTERS);
  const { t } = useTranslation();

  const items = useMemo(() => {
    const byPodId = new Map<string, PodHistoryItem>();
    (data?.myPodMemberships ?? []).forEach((item) => {
      const key = item.pod?.id ?? item.pod_id ?? item.id;
      if (!byPodId.has(key)) byPodId.set(key, item);
    });
    return Array.from(byPodId.values());
  }, [data]);

  const categories = catData?.categories ?? [];
  const visible = useMemo(() => applyPodHistory(items, filters, categories), [items, filters, categories]);

  if (loading && items.length === 0) {
    return <TipsLoader testId="pod-history-loading" />;
  }
  if (error) return (
    <Alert severity="error" data-testid="pod-history-error">
      {parseApiError(error)}
    </Alert>
  );
  if (items.length === 0) {
    return <EmptyLine text={t('mweb.podHistory.empty')} testId="pod-history-empty" />;
  }

  return (
    <Stack spacing={2} data-testid="pod-history-page" sx={{ maxWidth: 720, mx: 'auto' }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography component="h1" sx={{ fontSize: 20, fontWeight: 600, minWidth: 0 }} noWrap>
          {t('mweb.podHistory.title')}
        </Typography>
        <PodHistoryToolbar
          filters={filters}
          categories={categories}
          onChange={setFilters}
          onReset={() => setFilters(DEFAULT_POD_HISTORY_FILTERS)}
        />
      </Stack>

      {/* What the member said about the venues of these pods. */}
      <Link component={RouterLink} to={VENUE_FEEDBACK_HISTORY_PATH} variant="body2" sx={{ alignSelf: 'flex-start', fontWeight: 600 }} data-testid="pod-history-venue-feedback">
        {t('venueFeedback.history.title')}
      </Link>

      <TextField
        size="small"
        fullWidth
        placeholder={t('mweb.podHistory.searchPlaceholder')}
        value={filters.search}
        onChange={(event) => setFilters({ ...filters, search: event.target.value })}
        data-testid="pod-history-search"
        sx={searchSx}
        slotProps={{
          input: {
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon fontSize="small" sx={{ color: 'text.secondary' }} />
              </InputAdornment>
            ),
          },

          htmlInput: { 'aria-label': t('mweb.podHistory.searchAria') }
        }} />

      {visible.length === 0 ? (
        <EmptyLine text={t('mweb.podHistory.noPodsFound')} testId="pod-history-no-match" />
      ) : (
        <Stack data-testid="pod-history-list" spacing={`${spacing.cardGap}px`}>
          {visible.map((item) => (
            <PodHistoryListCard key={item.id} item={item} />
          ))}
        </Stack>
      )}
    </Stack>
  );
}
