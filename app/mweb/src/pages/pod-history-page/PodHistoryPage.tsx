import { useMemo, useState, type ReactNode } from 'react';
import { Link as RouterLink } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { spacing } from '@duncit/auth-tokens';
import { inPodHistoryTab, podHistoryTabCounts, type PodHistoryTab } from '@duncit/utils';
import { Alert, Box, InputAdornment, Stack, TextField, Typography, alpha } from '@mui/material';
import HistoryIcon from '@mui/icons-material/History';
import RateReviewIcon from '@mui/icons-material/RateReview';
import { DuncitButton } from '@duncit/buttons';
import SearchIcon from '@mui/icons-material/Search';
import { MY_POD_MEMBERSHIPS, POD_HISTORY_CATEGORIES, type PodHistoryCategory, type PodHistoryItem } from './queries';
import { applyPodHistory, DEFAULT_POD_HISTORY_FILTERS, type PodHistoryFilters } from './podHistoryFilter';
import PodHistoryToolbar from './PodHistoryToolbar';
import { VENUE_FEEDBACK_HISTORY_PATH } from '../venue-feedback/paths';
import TipsLoader from '../../components/TipsLoader';
import { parseApiError } from '../../utils/parseApiError';
import PodHistoryRow from './PodHistoryRow';
import PodHistorySections from './PodHistorySections';
import PodHistoryTabs from './PodHistoryTabs';
import { useTranslation } from '../../i18n/useTranslation';
import PageHeader from '../../components/PageHeader';
import { useGoBack } from '../../hooks/useGoBack';

/** The pill search field over the list. */
const searchSx = {
  '& .MuiOutlinedInput-root': {
    minHeight: 52,
    borderRadius: 999,
    bgcolor: 'background.paper',
    '& fieldset': { borderColor: 'transparent' },
  },
};

/** The small tonal pill native draws to the venue feedback (`soft`, `sm`). */
const feedbackSx = {
  alignSelf: 'flex-start',
  height: 36,
  minHeight: 36,
  px: 1.75,
  borderRadius: 999,
  fontSize: 13,
  fontWeight: 600,
  color: 'accent.main',
  bgcolor: (theme: { palette: { primary: { main: string } } }) => alpha(theme.palette.primary.main, 0.12),
} as const;

/** One icon on a soft disc and one short line — the page's empty states. */
function EmptyLine({ text, testId }: Readonly<{ text: string; testId: string }>) {
  return (
    <Stack spacing={1.5} data-testid={testId} sx={{ alignItems: 'center', py: 6, textAlign: 'center' }}>
      <Box
        sx={{
          width: 72,
          height: 72,
          borderRadius: '50%',
          bgcolor: 'action.hover',
          display: 'grid',
          placeItems: 'center',
        }}
      >
        <HistoryIcon sx={{ fontSize: 40, color: 'text.secondary' }} />
      </Box>
      <Typography sx={{ fontWeight: 600 }}>{text}</Typography>
    </Stack>
  );
}

export default function PodHistoryPage() {
  const { data, loading, error } = useQuery<{
    myPodMemberships: PodHistoryItem[];
  }>(MY_POD_MEMBERSHIPS, {
    fetchPolicy: 'cache-and-network',
  });
  const { data: catData } = useQuery<{ categories: PodHistoryCategory[] }>(POD_HISTORY_CATEGORIES, {
    fetchPolicy: 'cache-first',
  });
  const [filters, setFilters] = useState<PodHistoryFilters>(DEFAULT_POD_HISTORY_FILTERS);
  const [tab, setTab] = useState<PodHistoryTab>('ALL');
  const { t } = useTranslation();
  const goBack = useGoBack();

  const items = useMemo(() => {
    const byPodId = new Map<string, PodHistoryItem>();
    (data?.myPodMemberships ?? []).forEach((item) => {
      const key = item.pod?.id ?? item.pod_id ?? item.id;
      if (!byPodId.has(key)) byPodId.set(key, item);
    });
    return Array.from(byPodId.values());
  }, [data]);

  const categories = catData?.categories ?? [];
  const matching = useMemo(() => applyPodHistory(items, filters, categories), [items, filters, categories]);
  const visible = matching.filter((item) => inPodHistoryTab(item, tab));
  const toolbar =
    items.length > 0 ? (
      <PodHistoryToolbar
        filters={filters}
        categories={categories}
        onChange={setFilters}
        onReset={() => setFilters(DEFAULT_POD_HISTORY_FILTERS)}
      />
    ) : undefined;
  // The back bar stays over every state, as on the native screen: nothing else on the page leads out.
  const framed = (body: ReactNode) => (
    <Stack spacing={2} sx={{ maxWidth: 720, mx: 'auto' }}>
      <PageHeader testId="pod-history-header" title={t('mweb.podHistory.title')} onBack={goBack} right={toolbar} centred />
      {body}
    </Stack>
  );

  if (loading && items.length === 0) {
    return framed(<TipsLoader testId="pod-history-loading" />);
  }
  if (error)
    return framed(
      <Alert severity="error" data-testid="pod-history-error">
        {parseApiError(error)}
      </Alert>,
    );
  if (items.length === 0) {
    return framed(<EmptyLine text={t('mweb.podHistory.empty')} testId="pod-history-empty" />);
  }

  return framed(
    <Stack spacing={2} data-testid="pod-history-page">
      {/* What the member said about the venues of these pods. */}
      <DuncitButton
        component={RouterLink}
        to={VENUE_FEEDBACK_HISTORY_PATH}
        startIcon={<RateReviewIcon />}
        sx={feedbackSx}
        data-testid="pod-history-venue-feedback"
      >
        {t('venueFeedback.history.title')}
      </DuncitButton>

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

          htmlInput: { 'aria-label': t('mweb.podHistory.searchAria') },
        }}
      />

      <PodHistoryTabs tab={tab} counts={podHistoryTabCounts(matching)} onChange={setTab} />

      {visible.length === 0 && <EmptyLine text={t('mweb.podHistory.noPodsFound')} testId="pod-history-no-match" />}
      {/* The default order is drawn in sections; any other sort is one list in that order. */}
      {visible.length > 0 && filters.sort === DEFAULT_POD_HISTORY_FILTERS.sort && (
        <PodHistorySections items={visible} />
      )}
      {visible.length > 0 && filters.sort !== DEFAULT_POD_HISTORY_FILTERS.sort && (
        <Stack data-testid="pod-history-list" spacing={`${spacing.cardGap}px`}>
          {visible.map((item) => (
            <PodHistoryRow key={item.id} item={item} />
          ))}
        </Stack>
      )}
    </Stack>,
  );
}
