import { Typography } from '@mui/material';
import FormDialog from '../pages/employees/profile/dialogs/FormDialog';
import { NoteForm, type NoteFormProps } from './note-form';

interface Props extends Omit<NoteFormProps, 'onCancel' | 'testId'> {
  open: boolean;
  /** Unique per dialog: names the title for screen readers and prefixes the test ids. */
  id: string;
  title: string;
  /** What the decision does, shown above the note. */
  message: string;
  onClose: () => void;
}

/** A decision that takes a note, in a dialog that closes itself once the write lands. */
export default function NoteDialog({ open, id, title, message, onClose, onSubmit, ...form }: Readonly<Props>) {
  const submit = async (note: string) => {
    const saved = await onSubmit(note);
    if (saved) onClose();
    return saved;
  };
  return (
    <FormDialog open={open} id={id} title={title} onClose={onClose}>
      <Typography variant="body2" sx={{ mb: 2 }}>
        {message}
      </Typography>
      <NoteForm {...form} testId={`${id}-form`} onSubmit={submit} onCancel={onClose} />
    </FormDialog>
  );
}
