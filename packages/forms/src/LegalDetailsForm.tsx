import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Button, Stack, Typography } from '@mui/material';
import RhfTextField from './RhfTextField';
import {
  LEGAL_DETAILS_FIELDS,
  makeLegalDetailsSchema,
  missingLegalDetails,
  toLegalDetailsValues,
  type LegalDetailsField,
  type LegalDetailsKind,
  type LegalDetailsValues,
} from './schemas/legal-details';
import type { Translate } from './schemas/translate';

export interface LegalDetailsFormProps {
  /** The business itself, or its Grievance Officer. */
  kind: LegalDetailsKind;
  t: Translate;
  /** What is published now. The form follows it when it reloads. */
  saved: object | null | undefined;
  saving: boolean;
  /** When it was last changed, already formatted. Blank when never. */
  updatedAt?: string;
  onSubmit: (values: LegalDetailsValues) => Promise<unknown>;
}

/**
 * Published legal details as one form: Duncit's in the Legal portal, the pet
 * store's in the ecomm portal. A required detail still missing is named at the
 * top, because the public page shows it blank until then.
 */
export default function LegalDetailsForm({ kind, t, saved, saving, updatedAt = '', onSubmit }: Readonly<LegalDetailsFormProps>) {
  const values = useMemo(() => toLegalDetailsValues(kind, saved), [kind, saved]);
  const schema = useMemo(() => makeLegalDetailsSchema(t, kind), [t, kind]);
  const { control, handleSubmit, formState } = useForm<LegalDetailsValues>({
    resolver: zodResolver(schema),
    values,
    mode: 'onTouched',
  });
  const missing = missingLegalDetails(kind, saved);
  const labelOf = (name: string) => t(`shell.legalDetails.field.${name}`);
  const fields: readonly LegalDetailsField[] = LEGAL_DETAILS_FIELDS[kind];

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} data-testid={`legal-${kind}-form`}>
      <Stack spacing={2}>
        {missing.length > 0 && (
          <Alert severity="warning">
            {t('shell.legalDetails.missing', { vars: { fields: missing.map(labelOf).join(', ') } })}
          </Alert>
        )}
        {fields.map((field) => (
          <RhfTextField<LegalDetailsValues>
            key={field.name}
            control={control}
            name={field.name}
            label={labelOf(field.name)}
            required={field.required}
            multiline={field.multiline}
            minRows={field.multiline ? 2 : undefined}
            hint={field.name === 'gstin' ? t('shell.legalDetails.gstinHint') : undefined}
          />
        ))}
        <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
          <Button type="submit" variant="contained" loading={saving} disabled={!formState.isDirty}>
            {t('shell.common.save')}
          </Button>
          {updatedAt && (
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {t('shell.legalDetails.updated', { vars: { when: updatedAt } })}
            </Typography>
          )}
        </Stack>
      </Stack>
    </form>
  );
}
