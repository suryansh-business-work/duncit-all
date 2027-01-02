import { useMemo, useState } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import type { GrievanceSupportTicketOption } from '@duncit/utils';
import RhfTextField from '../components/RhfTextField';
import PinnedBottomBar from '../../components/PinnedBottomBar';
import SupportTicketField from './SupportTicketField';
import { useTranslation } from '../../i18n/useTranslation';
import { buildGrievanceSchema, grievanceDefaults, type GrievanceValues } from './grievance.types';

interface Props {
  loading?: boolean;
  /** The user's own support tickets, one of which this grievance may follow. */
  tickets: GrievanceSupportTicketOption[];
  ticketsLoading?: boolean;
  /** The signed-in account's contact details, once loaded. */
  prefill?: GrievanceValues;
  onSubmit: (values: GrievanceValues) => Promise<void> | void;
}

/**
 * Raise a grievance (RHF + Zod + MUI) — the mWeb twin of the native
 * GrievanceForm. Both build their rules from the same shared spec and render
 * the same localization keys, so the two forms accept and say the same things.
 */
export default function GrievanceForm({
  loading,
  tickets,
  ticketsLoading,
  prefill,
  onSubmit,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const [submitError, setSubmitError] = useState<string | null>(null);
  // Rebuilt when the language changes so the messages follow it.
  const schema = useMemo(() => buildGrievanceSchema(t), [t]);
  // What the account already answered is shown, not asked again: the person
  // the officer writes back to has to be the one signed in. A field the
  // account left blank (no phone or address on file yet) stays typeable, so a
  // required field is never a dead end.
  const fromAccount = (field: keyof GrievanceValues) =>
    prefill?.[field]
      ? { hint: t('grievance.fromAccount'), slotProps: { input: { readOnly: true } } }
      : {};

  const { control, handleSubmit } = useForm<GrievanceValues, any, GrievanceValues>({
    defaultValues: grievanceDefaults,
    // Applied when the account arrives; anything already typed is kept.
    values: prefill,
    resetOptions: { keepDirtyValues: true },
    resolver: zodResolver(schema) as unknown as Resolver<GrievanceValues, any, GrievanceValues>,
    mode: 'onTouched',
  });

  const submit = handleSubmit(async (values) => {
    setSubmitError(null);
    try {
      await onSubmit(values);
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : t('grievance.failed'));
    }
  });

  return (
    <form data-testid="grievance-form" noValidate onSubmit={submit}>
      <Stack spacing={1.5}>
        <RhfTextField
          control={control}
          name="name"
          label={t('grievance.field.name')}
          required
          autoComplete="name"
          {...fromAccount('name')}
        />
        <RhfTextField
          control={control}
          name="email"
          label={t('grievance.field.email')}
          required
          autoComplete="email"
          {...fromAccount('email')}
        />
        <RhfTextField
          control={control}
          name="phone"
          label={t('grievance.field.phone')}
          required
          autoComplete="tel"
          {...fromAccount('phone')}
        />
        <RhfTextField
          control={control}
          name="address"
          label={t('grievance.field.address')}
          autoComplete="street-address"
          hint={t('grievance.optional')}
          multiline
          minRows={2}
          {...fromAccount('address')}
        />
        <RhfTextField
          control={control}
          name="subject"
          label={t('grievance.field.subject')}
          required
        />
        <RhfTextField
          control={control}
          name="description"
          label={t('grievance.field.description')}
          hint={t('grievance.descriptionHint')}
          required
          multiline
          minRows={4}
        />
        <SupportTicketField control={control} options={tickets} loading={ticketsLoading} />
        {/* Pinned to the foot of the page, and still inside the form it submits. */}
        <PinnedBottomBar testId="grievance-send-bar">
          <Stack spacing={1} sx={{ flex: 1, minWidth: 0 }}>
            {submitError && <Alert data-testid="grievance-form-error" severity="error">{submitError}</Alert>}
            <DuncitButton
              data-testid="grievance-form-submit"
              type="submit"
              variant="contained"
              size="large"
              disabled={loading}
            >
              {loading ? t('grievance.submitting') : t('grievance.submit')}
            </DuncitButton>
          </Stack>
        </PinnedBottomBar>
      </Stack>
    </form>
  );
}
