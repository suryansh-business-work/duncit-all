import { useMutation } from '@apollo/client/react';
import { Alert } from '@mui/material';
import type { NotetakerNotesShape } from '@duncit/forms/schemas';
import { NotetakerActionItemsForm } from '../forms/notetaker-action-items';
import { NotetakerNotesForm } from '../forms/notetaker-notes';
import { useTranslation } from '../i18n';
import { UPDATE_NOTETAKER_NOTES, type NotetakerMeetingDetail } from '../operations';
import { useRun } from '../run';

interface Props {
  meeting: NotetakerMeetingDetail;
  /** Summary edits the summary and lists; actionItems edits the action items. */
  part: 'summary' | 'actionItems';
}

/** The Summary or Action items tab: the notes form once there are notes, else why there are none yet. */
export default function NotesPanel({ meeting, part }: Readonly<Props>) {
  const { t } = useTranslation();
  const run = useRun();
  const [update, { loading }] = useMutation(UPDATE_NOTETAKER_NOTES);
  if (!meeting.notes) {
    const generating = meeting.notes_status === 'GENERATING';
    return <Alert severity="info">{t(generating ? 'notetaker.notes.generating' : 'notetaker.notes.none')}</Alert>;
  }
  const save = async (notes: NotetakerNotesShape) => {
    await run(() => update({ variables: { id: meeting.id, notes } }), t('notetaker.toast.notesSaved'));
  };
  return part === 'summary' ? (
    <NotetakerNotesForm notes={meeting.notes} submitting={loading} onSubmit={save} />
  ) : (
    <NotetakerActionItemsForm notes={meeting.notes} submitting={loading} onSubmit={save} />
  );
}
