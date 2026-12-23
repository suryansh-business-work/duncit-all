import { useFieldArray, type Control } from 'react-hook-form';
import { Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '../../i18n';
import type { NotetakerNoteList, NotetakerNotesFormValues } from './notetaker-notes.types';

interface Props {
  control: Control<NotetakerNotesFormValues>;
  list: NotetakerNoteList;
}

/** One list of the notes (decisions, blockers…): a box a line, each removable, and Add. */
export default function NoteListField({ control, list }: Readonly<Props>) {
  const { t } = useTranslation();
  const { fields, append, remove } = useFieldArray({ control, name: list });
  const label = t(`notetaker.notes.${list}`);
  const headingId = `notetaker-notes-${list}`;
  return (
    <Stack spacing={1} role="group" aria-labelledby={headingId} data-testid={`notetaker-list-${list}`}>
      <Typography id={headingId} variant="subtitle2" component="h3">
        {label}
      </Typography>
      {fields.map((field, index) => (
        <Stack key={field.id} direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
          <RhfTextField control={control} name={`${list}.${index}.value`} label={t('notetaker.notes.item', { vars: { label, n: index + 1 } })} multiline fullWidth />
          <DuncitIconButton aria-label={t('notetaker.notes.remove', { vars: { label, n: index + 1 } })} onClick={() => remove(index)}>
            <DeleteOutlinedIcon />
          </DuncitIconButton>
        </Stack>
      ))}
      <div>
        <DuncitButton size="small" startIcon={<AddIcon />} onClick={() => append({ value: '' })}>
          {t('notetaker.notes.add', { vars: { label } })}
        </DuncitButton>
      </div>
    </Stack>
  );
}
