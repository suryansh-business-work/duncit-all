import { useId } from 'react';
import { DialogContentText } from '@mui/material';
import FormDialog from '../../components/FormDialog';
import { closeOnDone } from '../../lib/close-on-done';
import { LeaveNoteForm } from './note-form';

export interface LeaveNoteDialogProps {
  title: string;
  /** What is being cancelled or decided: the type, the dates, the days. */
  body: string;
  noteLabel: string;
  submitLabel: string;
  required: boolean;
  destructive?: boolean;
  onClose: () => void;
  onSubmit: (note: string | null) => Promise<boolean>;
}

/** Cancel, approve or decline one leave request, with a note. Mounted only while a request is chosen. */
export default function LeaveNoteDialog({ title, body, noteLabel, submitLabel, required, destructive, onClose, onSubmit }: Readonly<LeaveNoteDialogProps>) {
  const bodyId = useId();
  return (
    <FormDialog open title={title} onClose={onClose} describedBy={bodyId}>
      <DialogContentText id={bodyId} sx={{ mb: 2 }}>
        {body}
      </DialogContentText>
      <LeaveNoteForm
        required={required}
        label={noteLabel}
        submitLabel={submitLabel}
        destructive={destructive}
        onCancel={onClose}
        onSubmit={closeOnDone(onSubmit, onClose)}
      />
    </FormDialog>
  );
}
