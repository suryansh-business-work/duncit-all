import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { Alert, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EventIcon from '@mui/icons-material/Event';
import type { NotetakerBucket, NotetakerSource } from '@duncit/gql-types';
import { DuncitButton } from '@duncit/buttons';
import { DuncitTabs, tabPanelProps, useTabParam, type DuncitTabItem } from '@duncit/tabs';
import { PageHeader } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '../i18n';
import { NOTETAKER_AVAILABILITY, type NotetakerAvailability } from '../operations';
import { useInterval } from '../useInterval';
import CalendarControls from './CalendarControls';
import MeetingsTable from './MeetingsTable';
import ScheduleDialog from './ScheduleDialog';

export interface NotetakerConsoleProps {
  /** The console: each sees only its own meetings. */
  source: NotetakerSource;
  /** Where the console page lives; a meeting opens at `${basePath}/:id`. */
  basePath?: string;
}

const BUCKETS: NotetakerBucket[] = ['UPCOMING', 'LIVE', 'COMPLETED', 'FAILED'];
const TABS_ID = 'notetaker-buckets';
/** The Live tab is re-read this often: who is waiting to be admitted changes by the second. */
const LIVE_POLL_MS = 5000;

/** One console's Note Taker page: the switch, the calendar, Join now / Schedule and the four lists. */
export default function NotetakerConsole({ source, basePath = '/notetaker' }: Readonly<NotetakerConsoleProps>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const refetchRef = useRef<(() => void) | null>(null);
  const [scheduling, setScheduling] = useState<'now' | 'later' | null>(null);
  const { data, error, refetch } = useQuery<{ notetakerAvailability: NotetakerAvailability }>(NOTETAKER_AVAILABILITY, {
    variables: { source },
    fetchPolicy: 'cache-and-network',
  });
  const availability = data?.notetakerAvailability;
  const items = useMemo<DuncitTabItem<NotetakerBucket>[]>(() => BUCKETS.map((value) => ({ value, label: t(`notetaker.bucket.${value}`) })), [t]);
  const tabs = useTabParam<NotetakerBucket>({ items, fallback: 'UPCOMING' });
  const reloadRows = () => refetchRef.current?.();
  // A failed re-read is not lost: useQuery hands it back as `error`, shown above the lists.
  const reread = useCallback(() => refetch().catch(() => undefined), [refetch]);

  useInterval(reloadRows, tabs.value === 'LIVE' ? LIVE_POLL_MS : null);

  // Coming back from Google's consent tab: the calendar may be linked now.
  useEffect(() => {
    window.addEventListener('focus', reread);
    return () => window.removeEventListener('focus', reread);
  }, [reread]);

  const canSend = availability?.enabled ?? false;
  const changed = () => {
    reread();
    reloadRows();
  };

  return (
    <Stack spacing={2} data-testid="notetaker-console">
      <PageHeader
        title={t(`notetaker.console.title.${source}`)}
        subtitle={t('notetaker.console.subtitle')}
        actions={
          <>
            <DuncitButton variant="contained" startIcon={<AddIcon />} disabled={!canSend} onClick={() => setScheduling('now')} data-testid="notetaker-join-now">
              {t('notetaker.actions.joinNow')}
            </DuncitButton>
            <DuncitButton variant="outlined" startIcon={<EventIcon />} disabled={!canSend} onClick={() => setScheduling('later')} data-testid="notetaker-schedule">
              {t('notetaker.actions.schedule')}
            </DuncitButton>
          </>
        }
      />
      {availability && (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t(availability.sees_all ? 'notetaker.console.seesAll' : 'notetaker.console.seesOwn')}
        </Typography>
      )}
      {error && <Alert severity="error">{parseApiError(error)}</Alert>}
      {availability && !availability.enabled && (
        <Alert severity="warning" data-testid="notetaker-off">
          {[t('notetaker.console.off'), availability.reason].filter(Boolean).join(' ')}
        </Alert>
      )}
      {availability && <CalendarControls source={source} availability={availability} onChanged={changed} />}
      <DuncitTabs {...tabs} idPrefix={TABS_ID} variant="scrollable" allowScrollButtonsMobile />
      <div {...tabPanelProps(TABS_ID, tabs.value)}>
        <MeetingsTable
          key={tabs.value}
          source={source}
          bucket={tabs.value}
          tableId={`notetaker.${source}.${tabs.value}`}
          onOpen={(row) => navigate(`${basePath}/${row.id}`)}
          refetchRef={refetchRef}
        />
      </div>
      {scheduling && <ScheduleDialog source={source} open when={scheduling} onClose={() => setScheduling(null)} onScheduled={reloadRows} />}
    </Stack>
  );
}
