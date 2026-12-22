import { useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { FormHelperText, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { CaseAttachmentsField } from '../../shared/CaseAttachmentsField';
import { SaveStatus } from '../SaveStatus';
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
  const saving = state === 'saving';

  return (
    <Stack component="form" spacing={2} noValidate onSubmit={handleSubmit((values) => onSubmit(values.attachments))}>
      <Controller
        control={control}
        name="attachments"
        render={({ field, fieldState }) => (
          <>
            <CaseAttachmentsField
              value={field.value}
              onChange={(next) => field.onChange(next)}
              disabled={saving}
            />
            {fieldState.error ? <FormHelperText error>{fieldState.error.message}</FormHelperText> : null}
          </>
        )}
      />
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'flex-end' }}>
        <SaveStatus state={state} dirty={formState.isDirty} />
        <DuncitButton onClick={onCancel} disabled={saving}>
          {t('shell.common.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" variant="contained" loading={saving} disabled={!formState.isDirty}>
          {t('shell.common.save')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
