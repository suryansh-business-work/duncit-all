import { useFieldArray } from 'react-hook-form';
import { Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '../../i18n';
import { useNotesForm } from '../notetaker-notes';
import ActionItemRow from './ActionItemRow';
import type { NotetakerActionItemsFormProps } from './notetaker-action-items.types';

/** The Action items tab: each item editable, removable, and new ones added; saved with the rest of the notes. */
export default function NotetakerActionItemsForm({ notes, submitting, onSubmit }: Readonly<NotetakerActionItemsFormProps>) {
  const { t } = useTranslation();
  const { form, submit } = useNotesForm(notes, onSubmit);
  const { fields, append, remove } = useFieldArray({ control: form.control, name: 'action_items' });
  return (
    <Stack component="form" noValidate spacing={2} onSubmit={submit} data-testid="notetaker-action-items-form">
      {fields.length === 0 && (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('notetaker.actionItems.empty')}
        </Typography>
      )}
      {fields.map((field, index) => (
        <ActionItemRow key={field.id} control={form.control} index={index} onRemove={() => remove(index)} />
      ))}
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
        <DuncitButton startIcon={<AddIcon />} onClick={() => append({ text: '', owner: '', due: '', done: false })}>
          {t('notetaker.actionItems.add')}
        </DuncitButton>
        <DuncitButton type="submit" variant="contained" loading={submitting} disabled={submitting}>
          {t('notetaker.actionItems.save')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
