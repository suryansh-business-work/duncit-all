import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { VENUE_POS_NOTE_MAX } from '@duncit/utils';
import { useVenueSmartCopy } from '../../shared/copy';
import FormButtons from '../../shared/FormButtons';
import { makeNoteSchema, type NoteValues } from './note.types';

interface Props {
  /** The note the bill has now ('' for none). */
  initial: string;
  onSubmit: (values: NoteValues) => Promise<void>;
  onCancel: () => void;
}

/** The order's note for the kitchen, typed once for every item on the bill. */
export default function NoteForm({ initial, onSubmit, onCancel }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  const schema = useMemo(() => makeNoteSchema(t), [t]);
  const { control, handleSubmit, formState } = useForm<NoteValues>({ resolver: zodResolver(schema), defaultValues: { note: initial } });
  return (
    <Stack spacing={2} component="form" onSubmit={handleSubmit(onSubmit)} noValidate data-testid="note-form">
      <RhfTextField
        control={control}
        name="note"
        label={t('venueSmartPos.note.title')}
        hint={t('venueSmartPos.note.hint')}
        multiline
        minRows={2}
        slotProps={{ htmlInput: { maxLength: VENUE_POS_NOTE_MAX } }}
      />
      <FormButtons submitLabel={t('venueSmartWebPos.common.save')} busy={formState.isSubmitting} onCancel={onCancel} testId="note" />
    </Stack>
  );
}
