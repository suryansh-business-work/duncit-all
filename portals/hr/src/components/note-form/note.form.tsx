import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { RhfTextField } from '@duncit/forms';
import { makeHrNoteSchema } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/app-settings';
import { HR_LEAVE_LIMITS } from '@duncit/utils';
import FormShell from '../../pages/employees/profile/dialogs/FormShell';
import type { NoteFormProps, NoteFormValues } from './note.types';

/**
 * One note with a decision: approving or sending back a payroll, holding a
 * salary, deciding or cancelling leave, deciding a salary-account change.
 * The rules are the shared `makeHrNoteSchema`, the same the server re-checks.
 */
export default function NoteForm({ label, hint, required, submitLabel, testId, onSubmit, onCancel }: Readonly<NoteFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeHrNoteSchema(t, required), [t, required]);
  const methods = useForm<NoteFormValues>({ resolver: zodResolver(schema), defaultValues: { note: '' } });
  return (
    <FormShell methods={methods} onSubmit={(values) => onSubmit(values.note)} onCancel={onCancel} submitLabel={submitLabel} testId={testId}>
      <RhfTextField
        control={methods.control}
        name="note"
        label={label}
        hint={hint}
        required={required}
        multiline
        minRows={3}
        slotProps={{ htmlInput: { maxLength: HR_LEAVE_LIMITS.noteMax, 'data-testid': `${testId}-note` } }}
      />
    </FormShell>
  );
}
