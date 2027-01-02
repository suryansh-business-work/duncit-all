import { useState } from 'react';
import { Alert, Box, InputAdornment, Stack, TextField, Typography } from '@mui/material';
import EventNoteRoundedIcon from '@mui/icons-material/EventNoteRounded';
import SearchIcon from '@mui/icons-material/Search';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { Loader, useDebouncedValue } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import StudioPageHeader from '../../components/StudioPageHeader';
import { useTranslation } from '../../i18n/useTranslation';
import LoadErrorAlert from '../banner-kit-page/LoadErrorAlert';
import HostEventRequestCard from './HostEventRequestCard';
import HostEventRequestCountTiles from './HostEventRequestCountTiles';
import { useHostEventRequests } from './useHostEventRequests';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

/**
 * Host Options › Event Requests (/host/event-requests) — the Partner app's
 * EventRequestsPage for a host (scope owner) and native's screen: what members
 * asked the host to run, every status's count, a search, and Mark fulfilled /
 * Dismiss on an open request. Publishing a pod closes the open ones itself.
 */
export default function HostEventRequestsPage() {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const inbox = useHostEventRequests(useDebouncedValue(search, 300));

  return (
    <Stack spacing={2} sx={{ maxWidth: 760, mx: 'auto', width: '100%' }} data-testid="host-event-requests-page">
      <StudioPageHeader icon={<EventNoteRoundedIcon fontSize="small" />} title={t('mweb.studioOptions.eventRequests')} />
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('publicPage.eventRequests.ownerHostSubtitle')}
      </Typography>
      <HostEventRequestCountTiles counts={inbox.counts} failed={inbox.countsFailed} />
      <TextField
        size="small"
        type="search"
        label={t('publicPage.eventRequests.search')}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        slotProps={{
          htmlInput: { 'data-testid': 'host-event-requests-search' },
          input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" aria-hidden /></InputAdornment> },
        }}
      />
      {inbox.feedback && (
        <Alert severity={inbox.feedback.ok ? 'success' : 'error'} onClose={inbox.clearFeedback} data-testid="host-event-requests-feedback">
          {inbox.feedback.text}
        </Alert>
      )}
      {inbox.error && (
        <LoadErrorAlert testId="host-event-requests-error" message={parseApiError(inbox.error, t('availability.eventInbox.loadFailed'))} onRetry={inbox.refetch} />
      )}
      {inbox.loading && <Loader size={24} sx={{ py: 3 }} />}
      {!inbox.loading && !inbox.error && inbox.rows.length === 0 && (
        <Typography variant="body2" sx={{ color: 'text.secondary', textAlign: 'center' }} data-testid="host-event-requests-empty">
          {t('publicPage.eventRequests.empty')}
        </Typography>
      )}
      {inbox.rows.length > 0 && (
        <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 1.5, ...RISE_CHILDREN_SX }}>
          {inbox.rows.map((request) => (
            <HostEventRequestCard key={request.id} request={request} busyId={inbox.busyId} onClose={(row, status) => fireAndForget(inbox.close(row, status), logs.mWeb, 'HostEventRequests', 'close')} />
          ))}
        </Box>
      )}
      {inbox.hasMore && (
        <DuncitButton variant="outlined" onClick={inbox.loadMore} sx={{ alignSelf: 'center' }} data-testid="host-event-requests-load-more">
          {t('availability.eventInbox.loadMore')}
        </DuncitButton>
      )}
    </Stack>
  );
}
