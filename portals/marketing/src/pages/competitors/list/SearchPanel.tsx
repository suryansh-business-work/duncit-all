import { useEffect, useRef } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Stack, Typography } from '@mui/material';
import { SectionCard, StatusChip } from '@duncit/ui';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { useUserData } from '@duncit/user-context';
import { parseApiError } from '@duncit/utils';
import { SEARCH_COLORS, SEARCH_LABEL } from '../copy';
import { canManageCompetitors } from '../paths';
import { COMPETITOR_SEARCHES, START_COMPETITOR_SEARCH } from '../queries';
import SearchForm from '../search-form';
import { useAction } from '../useAction';
import { usePolling } from '../usePolling';
import type { Search } from '../types';

const SHOWN = 3;

/** One search: when, what for, and how it ended. */
function SearchLine({ search }: Readonly<{ search: Search }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const outcome = search.status === 'DONE' ? t('marketing.competitors.found.outcome', { vars: { found: String(search.found), added: String(search.added) } }) : search.error;
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
      <StatusChip status={search.status} colorMap={SEARCH_COLORS} label={t(SEARCH_LABEL[search.status])} />
      <Typography variant="body2">{search.brief || t('marketing.competitors.found.general')}</Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {[search.created_at ? formatDateTime(search.created_at) : '', outcome].filter(Boolean).join(' · ')}
      </Typography>
    </Stack>
  );
}

interface Props {
  businessId: string;
  /** Told once a running search has ended, so the results can be read again. Pass a stable function. */
  onFinished: () => void;
}

/** Search the internet for competitors of a business, and what the last searches did. */
export default function SearchPanel({ businessId, onFinished }: Readonly<Props>) {
  const { t } = useTranslation();
  const { user } = useUserData();
  const canManage = canManageCompetitors(user?.roles);
  const { busy, run } = useAction();
  const { data, error, startPolling, stopPolling } = useQuery<{ competitorSearches: Search[] }>(COMPETITOR_SEARCHES, { variables: { business_id: businessId }, fetchPolicy: 'cache-and-network' });
  const [start] = useMutation(START_COMPETITOR_SEARCH, { refetchQueries: [COMPETITOR_SEARCHES], awaitRefetchQueries: true });
  const searches = data?.competitorSearches ?? [];
  const running = searches.some(({ status }) => status === 'RUNNING');
  usePolling(running, startPolling, stopPolling);

  const wasRunning = useRef(false);
  useEffect(() => {
    if (wasRunning.current && !running) onFinished();
    wasRunning.current = running;
  }, [running, onFinished]);

  const search = (brief: string) => run('search', () => start({ variables: { business_id: businessId, brief } }), t('marketing.competitors.found.started'));

  return (
    <SectionCard title={t('marketing.competitors.found.title')} subtitle={t('marketing.competitors.found.subtitle')}>
      <Stack spacing={1.5}>
        {Boolean(error) && <Alert severity="error">{parseApiError(error)}</Alert>}
        {canManage ? (
          <SearchForm busy={busy || running} onSubmit={search} />
        ) : (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('marketing.competitors.found.managersOnly')}
          </Typography>
        )}
        <Stack spacing={0.5} role="status" aria-live="polite" data-testid="competitor-searches">
          {searches.slice(0, SHOWN).map((one) => (
            <SearchLine key={one.id} search={one} />
          ))}
        </Stack>
      </Stack>
    </SectionCard>
  );
}
