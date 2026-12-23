import { MaterialIcons } from '@expo/vector-icons';
import { useFieldArray, type Control } from 'react-hook-form';
import { Text, XStack, YStack, useTheme } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { IconAction } from '@/components/settings-editors/IconAction';
import { TextField } from '@/components/TextField';
import { useTranslation } from '@/hooks/useTranslation';
import { noteListLabel, type NoteList, type NotetakerNotesValues } from './notetaker-notes.types';

interface Props {
  control: Control<NotetakerNotesValues>;
  list: NoteList;
}

/** One list of the notes (Decisions, Blockers…) as rows to edit, remove and add to. */
export function NoteListField({ control, list }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { fields, append, remove } = useFieldArray({ control, name: list });
  const label = noteListLabel(list, t);
  return (
    <YStack gap="$2" role="group" aria-label={label} testID={`notes-list-${list}`}>
      <Text fontWeight="700">{label}</Text>
      {fields.map((field, index) => {
        const n = index + 1;
        return (
          <XStack key={field.id} gap="$2" alignItems="flex-end">
            <YStack flex={1}>
              <TextField
                control={control}
                name={`${list}.${index}.value`}
                label={t('notetaker.notes.item', { vars: { label, n } })}
                multiline
                testID={`notes-${list}-${index}`}
              />
            </YStack>
            <IconAction
              icon="delete"
              label={t('notetaker.notes.remove', { vars: { label, n } })}
              onPress={() => remove(index)}
              danger
              testID={`notes-${list}-remove-${index}`}
            />
          </XStack>
        );
      })}
      <XStack>
        <DuncitButton
          label={t('notetaker.notes.add', { vars: { label } })}
          onPress={() => append({ value: '' })}
          variant="ghost"
          size="sm"
          icon={<MaterialIcons name="add" size={18} color={theme.accentText?.val} />}
          testID={`notes-${list}-add`}
        />
      </XStack>
    </YStack>
  );
}
