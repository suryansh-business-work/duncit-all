import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '../../i18n';
import NoteListField from './NoteListField';
import { NOTETAKER_NOTE_LISTS, type NotetakerNotesFormProps } from './notetaker-notes.types';
import { useNotesForm } from './useNotesForm';

/** The Summary tab: the summary and every list the notes keep, editable, saved whole. */
export default function NotetakerNotesForm({ notes, submitting, onSubmit }: Readonly<NotetakerNotesFormProps>) {
  const { t } = useTranslation();
  const { form, submit } = useNotesForm(notes, onSubmit);
  return (
    <Stack component="form" noValidate spacing={3} onSubmit={submit} data-testid="notetaker-notes-form">
      <RhfTextField control={form.control} name="summary" label={t('notetaker.notes.summary')} multiline minRows={4} fullWidth />
      {NOTETAKER_NOTE_LISTS.map((list) => (
        <NoteListField key={list} control={form.control} list={list} />
      ))}
      <div>
        <DuncitButton type="submit" variant="contained" loading={submitting} disabled={submitting}>
          {t('notetaker.notes.save')}
        </DuncitButton>
      </div>
    </Stack>
  );
}
