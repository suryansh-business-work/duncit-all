import { Text, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { useTranslation } from '@/hooks/useTranslation';
import type { NotesForm } from './useNotesForm';

interface Props {
  notes: NotesForm;
  label: string;
  testID: string;
}

/** A notes tab's save button, with what came of the last save. */
export function SaveRow({ notes, label, testID }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <YStack gap="$2">
      <DuncitButton
        label={label}
        onPress={() => void notes.save()}
        loading={notes.form.formState.isSubmitting}
        fullWidth
        testID={testID}
      />
      {notes.saved ? (
        <Text color="$success" role="status" aria-live="polite" testID={`${testID}-done`}>
          {t('notetaker.toast.notesSaved')}
        </Text>
      ) : null}
      {notes.error ? (
        <Text color="$danger" role="alert" testID={`${testID}-error`}>
          {notes.error}
        </Text>
      ) : null}
    </YStack>
  );
}
