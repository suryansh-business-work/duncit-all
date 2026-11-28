import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { makeHrNoteSchema } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/app-settings';
import { HR_LEAVE_LIMITS } from '@duncit/utils';
import type { LeaveNoteFormProps, LeaveNoteFormValues } from './leave-note.types';

/**
 * The note that goes with cancelling, approving or declining a leave request —
 * the same rule as the HR console and the server (`makeHrNoteSchema`): optional
 * unless declining, where the employee is owed a reason.
 */
export default function LeaveNoteForm({ required, label, submitLabel, destructive, onCancel, onSubmit }: Readonly<LeaveNoteFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeHrNoteSchema(t, required), [t, required]);
  const {
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<LeaveNoteFormValues>({ resolver: zodResolver(schema), defaultValues: { note: '' } });

  return (
    <Stack
      component="form"
      noValidate
      spacing={2}
      onSubmit={handleSubmit(async (values) => {
        await onSubmit(values.note.trim() || null);
      })}
      data-testid="leave-note-form"
    >
      <RhfTextField
        control={control}
        name="note"
        label={label}
        required={required}
        multiline
        minRows={2}
        slotProps={{ htmlInput: { maxLength: HR_LEAVE_LIMITS.noteMax, 'data-testid': 'leave-note-input' } }}
      />
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
        <DuncitButton onClick={onCancel} disabled={isSubmitting} data-testid="leave-note-cancel">
          {t('employeeSelf.common.back')}
        </DuncitButton>
        <DuncitButton type="submit" variant="contained" color={destructive ? 'error' : 'primary'} loading={isSubmitting} data-testid="leave-note-submit">
          {submitLabel}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
