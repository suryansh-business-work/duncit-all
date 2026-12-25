import { useState } from 'react';
import { Text, YStack } from 'tamagui';

import { TabBar } from '@/components/TabBar';
import type { MeetingDetail } from '@/features/notetaker/types';
import {
  NotetakerActionItemsForm,
  NotetakerNotesForm,
  useNotesForm,
} from '@/forms/notetaker-notes';
import { useTranslation } from '@/hooks/useTranslation';
import type { Translate } from '@/i18n/fallback';
import { ActivityTab } from './ActivityTab';
import { DeliveriesTab } from './DeliveriesTab';
import { MeetingActionsBar } from './MeetingActionsBar';
import { MeetingFacts } from './MeetingFacts';
import { RecordingBar } from './RecordingBar';
import { TranscriptTab } from './TranscriptTab';

type Tab = 'summary' | 'actionItems' | 'transcript' | 'deliveries' | 'activity';
const TABS: readonly Tab[] = ['summary', 'actionItems', 'transcript', 'deliveries', 'activity'];

/** Why the notes tabs have nothing to edit yet: being written, or none written; null when there are notes. */
function notesNoticeOf(meeting: MeetingDetail, t: Translate): string | null {
  if (meeting.notes_status === 'GENERATING') return t('notetaker.notes.generating');
  return meeting.notes ? null : t('notetaker.notes.none');
}

interface Props {
  meeting: MeetingDetail;
  onChanged: () => void;
  onDeleted: () => void;
}

/** A loaded meeting: its facts, its actions, and the Summary / Action items / Transcript / Activity tabs. */
export function MeetingBody({ meeting, onChanged, onDeleted }: Readonly<Props>) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('summary');
  const notes = useNotesForm(meeting.id, meeting.notes, onChanged);
  const labels: Record<Tab, string> = {
    summary: t('notetaker.tab.summary'),
    actionItems: t('notetaker.tab.actionItems'),
    transcript: t('notetaker.tab.transcript'),
    deliveries: t('notetaker.tab.deliveries'),
    activity: t('notetaker.tab.activity'),
  };
  const notesNotice = notesNoticeOf(meeting, t);

  return (
    <YStack gap="$3">
      <MeetingFacts meeting={meeting} />
      <MeetingActionsBar meeting={meeting} onChanged={onChanged} onDeleted={onDeleted} />
      {meeting.has_recording ? <RecordingBar meetingId={meeting.id} /> : null}
      <TabBar
        tabs={TABS.map((key) => ({ key, label: labels[key] }))}
        active={tab}
        onChange={setTab}
        testID="meeting-tab"
      />
      {(tab === 'summary' || tab === 'actionItems') && notesNotice ? (
        <Text color="$muted" testID="meeting-notes-notice">
          {notesNotice}
        </Text>
      ) : null}
      {tab === 'summary' && !notesNotice ? <NotetakerNotesForm notes={notes} /> : null}
      {tab === 'actionItems' && !notesNotice ? <NotetakerActionItemsForm notes={notes} /> : null}
      {tab === 'transcript' ? (
        <TranscriptTab id={meeting.id} ready={meeting.transcript_ready} />
      ) : null}
      {tab === 'deliveries' ? <DeliveriesTab meetingId={meeting.id} /> : null}
      {tab === 'activity' ? <ActivityTab events={meeting.events} /> : null}
    </YStack>
  );
}
