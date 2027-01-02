import { useState } from 'react';
import { Dialog, DialogContent, DialogTitle, Stack, TextField, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { ConfirmProvider, FormDialogActions, NotifyProvider, useConfirm, useNotify } from '@duncit/dialogs';
import { defineDemo, defineDemos } from '../types';

interface ConfirmMock {
  title: string;
  message: string;
  confirmLabel: string;
  destructive: boolean;
  /** A red-outline confirm button instead of a filled one. */
  outlined: boolean;
}

/**
 * Hoisted to module scope: a component defined inside another component is
 * remounted on every render, which would close the very dialog it opened.
 */
function ConfirmStage({ mock }: Readonly<{ mock: ConfirmMock }>) {
  const confirm = useConfirm();
  const { notify } = useNotify();
  const [answer, setAnswer] = useState<string>('—');

  const ask = async () => {
    const ok = await confirm({
      title: mock.title,
      message: mock.message,
      confirmLabel: mock.confirmLabel,
      destructive: mock.destructive,
      outlined: mock.outlined,
    });
    setAnswer(ok ? 'confirmed' : 'cancelled');
    notify(ok ? 'Pod cancelled' : 'Nothing changed', ok ? 'success' : 'info');
  };

  return (
    <Stack direction="row" spacing={2} sx={{
      alignItems: "center"
    }}>
      <DuncitButton variant="contained" color={mock.destructive ? 'error' : 'primary'} onClick={ask}>
        {mock.title}
      </DuncitButton>
      <Typography variant="body2" sx={{
        color: "text.secondary"
      }}>
        Last answer: <strong>{answer}</strong>
      </Typography>
    </Stack>
  );
}

interface FormMock {
  title: string;
  label: string;
}

/** A form dialog whose footer is FormDialogActions: Save submits the form, Cancel closes it. */
function FormStage({ mock }: Readonly<{ mock: FormMock }>) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState<string>('—');
  const [value, setValue] = useState('');
  return (
    <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
      <DuncitButton variant="contained" onClick={() => setOpen(true)}>
        {mock.title}
      </DuncitButton>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        Saved: <strong>{saved}</strong>
      </Typography>
      <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="xs">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setSaved(value || '—');
            setOpen(false);
          }}
        >
          <DialogTitle>{mock.title}</DialogTitle>
          <DialogContent>
            <TextField fullWidth margin="dense" label={mock.label} value={value} onChange={(event) => setValue(event.target.value)} />
          </DialogContent>
          <FormDialogActions onCancel={() => setOpen(false)} />
        </form>
      </Dialog>
    </Stack>
  );
}

export default defineDemos('dialogs', [
  defineDemo<ConfirmMock>({
    id: 'confirm',
    title: 'useConfirm — a promise, not a callback tree',
    note:
      'Press it. The dialog resolves to true/false, so the caller reads like ordinary code — and the toast comes from the same package.',
    mock: {
      title: 'Cancel this pod?',
      message: 'All 7 attendees are refunded in full and the venue slot is released.',
      confirmLabel: 'Cancel pod',
      destructive: true,
      outlined: false,
    },
    render: (mock) => (
      <NotifyProvider>
        <ConfirmProvider>
          <ConfirmStage mock={mock} />
        </ConfirmProvider>
      </NotifyProvider>
    ),
  }),
  defineDemo<FormMock>({
    id: 'form-dialog-actions',
    title: 'FormDialogActions — the Cancel + Save footer',
    note: 'Open it, type a note and press Save: the footer submits the surrounding form, and Cancel closes without saving.',
    mock: { title: 'Update the request', label: 'Note' },
    render: (mock) => <FormStage mock={mock} />,
  }),
]);
