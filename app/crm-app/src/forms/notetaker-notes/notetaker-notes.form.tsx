import { YStack } from 'tamagui';

import { TextField } from '@/components/TextField';
import { useTranslation } from '@/hooks/useTranslation';
import { NoteListField } from './NoteListField';
import { NOTE_LISTS } from './notetaker-notes.types';
import { SaveRow } from './SaveRow';
import type { NotesForm } from './useNotesForm';

/** The Summary tab: the summary and every list of the notes, edited in place and saved together. */
export function NotetakerNotesForm({ notes }: Readonly<{ notes: NotesForm }>) {
  const { t } = useTranslation();
  const { control } = notes.form;
  return (
    <YStack gap="$4" testID="notetaker-notes-form">
      <TextField
        control={control}
        name="summary"
        label={t('notetaker.notes.summary')}
        multiline
        testID="notes-summary"
      />
      {NOTE_LISTS.map((list) => (
        <NoteListField key={list} control={control} list={list} />
      ))}
      <SaveRow notes={notes} label={t('notetaker.notes.save')} testID="notes-save" />
    </YStack>
  );
}
