import { useEffect, useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { Box, Stack } from '@mui/material';
import { DuncitTabs, tabPanelProps, useTabParam, type DuncitTabItem } from '@duncit/tabs';
import { BackButton, PageHeader, QueryGuard } from '@duncit/ui';
import { useTranslation } from '../i18n';
import { shouldPoll } from '../meeting';
import { NOTETAKER_MEETING, type NotetakerMeetingDetail as Meeting } from '../operations';
import ActivityPanel from './ActivityPanel';
import DetailActions from './DetailActions';
import DeliveriesPanel from './DeliveriesPanel';
import DetailHeader from './DetailHeader';
import NotesPanel from './NotesPanel';
import RecordingPanel from './RecordingPanel';
import TranscriptPanel from './TranscriptPanel';
import { useDetailActions } from './useDetailActions';

export interface NotetakerMeetingDetailProps {
  id: string;
  /** The console page this meeting belongs to: Back and Delete return there. */
  basePath?: string;
}

type DetailTab = 'summary' | 'actionItems' | 'transcript' | 'deliveries' | 'activity';
const TAB_KEYS: DetailTab[] = ['summary', 'actionItems', 'transcript', 'deliveries', 'activity'];
const TABS_ID = 'notetaker-meeting';
/** While the bot is busy or the notes are being written, the page re-reads this often. */
const POLL_MS = 5000;

/** One meeting: its state and actions, then its notes, action items, transcript and activity. */
export default function NotetakerMeetingDetail({ id, basePath = '/notetaker' }: Readonly<NotetakerMeetingDetailProps>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data, loading, error, startPolling, stopPolling } = useQuery<{ notetakerMeeting: Meeting }>(NOTETAKER_MEETING, {
    variables: { id },
    fetchPolicy: 'cache-and-network',
  });
  const meeting = data?.notetakerMeeting;
  const api = useDetailActions(id, () => navigate(basePath));
  const items = useMemo<DuncitTabItem<DetailTab>[]>(() => TAB_KEYS.map((value) => ({ value, label: t(`notetaker.tab.${value}`) })), [t]);
  const tabs = useTabParam<DetailTab>({ items, fallback: 'summary' });
  const polling = meeting ? shouldPoll(meeting) : false;

  useEffect(() => {
    if (!polling) return undefined;
    startPolling(POLL_MS);
    return () => stopPolling();
  }, [polling, startPolling, stopPolling]);

  return (
    <Stack spacing={2} data-testid="notetaker-meeting-detail">
      <Box>
        <BackButton to={basePath}>{t('notetaker.actions.back')}</BackButton>
      </Box>
      <QueryGuard loading={loading && !meeting} error={meeting ? undefined : error} notFound={!meeting}>
        {meeting && (
          <Stack spacing={2}>
            <PageHeader title={meeting.title} subtitle={meeting.owner_name} />
            <DetailActions meeting={meeting} api={api} />
            <DetailHeader meeting={meeting} />
            {meeting.has_recording && <RecordingPanel meetingId={meeting.id} />}
            <DuncitTabs {...tabs} idPrefix={TABS_ID} variant="scrollable" allowScrollButtonsMobile />
            <Box {...tabPanelProps(TABS_ID, tabs.value)}>
              {(tabs.value === 'summary' || tabs.value === 'actionItems') && <NotesPanel meeting={meeting} part={tabs.value} />}
              {tabs.value === 'transcript' && <TranscriptPanel meeting={meeting} />}
              {tabs.value === 'deliveries' && <DeliveriesPanel meetingId={meeting.id} />}
              {tabs.value === 'activity' && <ActivityPanel events={meeting.events} />}
            </Box>
          </Stack>
        )}
      </QueryGuard>
    </Stack>
  );
}
