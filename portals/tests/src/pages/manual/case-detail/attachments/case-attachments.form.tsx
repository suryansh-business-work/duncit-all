import { useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { FormHelperText, Stack } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { CaseAttachmentsField } from '../../shared/CaseAttachmentsField';
import { SectionActions } from '../SectionActions';
import type { SaveState } from '../useSaveCase';
import { caseAttachmentsSchema, type CaseAttachmentsValues } from './case-attachments.types';

interface Props {
  initial: string[];
  state: SaveState;
  onSubmit: (attachments: string[]) => Promise<void>;
  onCancel: () => void;
}

/** Add and remove a case's pictures and videos; Save writes the whole list. */
export default function CaseAttachmentsForm({ initial, state, onSubmit, onCancel }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(() => caseAttachmentsSchema(t), [t]);
  const { control, handleSubmit, formState } = useForm<CaseAttachmentsValues>({
    resolver: zodResolver(schema),
    defaultValues: { attachments: initial },
  });

  return (
    <Stack component="form" spacing={2} noValidate onSubmit={handleSubmit((values) => onSubmit(values.attachments))}>
      <Controller
        control={control}
        name="attachments"
        render={({ field, fieldState }) => (
          <>
            <CaseAttachmentsField value={field.value} onChange={(next) => field.onChange(next)} disabled={state === 'saving'} />
            {fieldState.error ? <FormHelperText error>{fieldState.error.message}</FormHelperText> : null}
          </>
        )}
      />
      <SectionActions state={state} dirty={formState.isDirty} onCancel={onCancel} />
    </Stack>
  );
}
