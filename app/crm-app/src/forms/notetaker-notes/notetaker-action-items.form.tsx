import { MaterialIcons } from '@expo/vector-icons';
import { useController, useFieldArray, type Control } from 'react-hook-form';
import { Text, XStack, YStack, useTheme } from 'tamagui';

import { CheckRow } from '@/components/CheckRow';
import { DuncitButton } from '@/components/DuncitButton';
import { IconAction } from '@/components/settings-editors/IconAction';
import { TextField } from '@/components/TextField';
import { useTranslation } from '@/hooks/useTranslation';
import type { NotetakerNotesValues } from './notetaker-notes.types';
import { SaveRow } from './SaveRow';
import type { NotesForm } from './useNotesForm';

function DoneBox({
  control,
  index,
}: Readonly<{ control: Control<NotetakerNotesValues>; index: number }>) {
  const { t } = useTranslation();
  const { field } = useController({ control, name: `action_items.${index}.done` });
  return (
    <CheckRow
      checked={field.value}
      onChange={field.onChange}
      label={t('notetaker.actionItems.done')}
      testID={`action-item-done-${index}`}
    />
  );
}

/** The Action items tab: what someone said they will do, by whom and when, edited in place. */
export function NotetakerActionItemsForm({ notes }: Readonly<{ notes: NotesForm }>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { control } = notes.form;
  const { fields, append, remove } = useFieldArray({ control, name: 'action_items' });
  return (
    <YStack gap="$4" testID="notetaker-action-items-form">
      {fields.length === 0 ? <Text color="$muted">{t('notetaker.actionItems.empty')}</Text> : null}
      {fields.map((field, index) => (
        <YStack
          key={field.id}
          gap="$2"
          borderWidth={1}
          borderColor="$borderColor"
          borderRadius="$4"
          padding="$3"
        >
          <XStack alignItems="flex-end" gap="$2">
            <YStack flex={1}>
              <TextField
                control={control}
                name={`action_items.${index}.text`}
                label={t('notetaker.actionItems.text')}
                multiline
                required
                testID={`action-item-text-${index}`}
              />
            </YStack>
            <IconAction
              icon="delete"
              label={t('notetaker.actionItems.remove', { vars: { n: index + 1 } })}
              onPress={() => remove(index)}
              danger
              testID={`action-item-remove-${index}`}
            />
          </XStack>
          <TextField
            control={control}
            name={`action_items.${index}.owner`}
            label={t('notetaker.actionItems.owner')}
            testID={`action-item-owner-${index}`}
          />
          <TextField
            control={control}
            name={`action_items.${index}.due`}
            label={t('notetaker.actionItems.due')}
            testID={`action-item-due-${index}`}
          />
          <DoneBox control={control} index={index} />
        </YStack>
      ))}
      <XStack>
        <DuncitButton
          label={t('notetaker.actionItems.add')}
          onPress={() => append({ text: '', owner: '', due: '', done: false })}
          variant="ghost"
          size="sm"
          icon={<MaterialIcons name="add" size={18} color={theme.accentText?.val} />}
          testID="action-item-add"
        />
      </XStack>
      <SaveRow notes={notes} label={t('notetaker.actionItems.save')} testID="action-items-save" />
    </YStack>
  );
}
