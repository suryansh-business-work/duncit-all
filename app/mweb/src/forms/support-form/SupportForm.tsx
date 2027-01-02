import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Chip, InputAdornment, MenuItem, Stack, TextField } from '@mui/material';
import SubjectIcon from '@mui/icons-material/Subject';
import CategoryIcon from '@mui/icons-material/Category';
import EventIcon from '@mui/icons-material/Event';
import { DuncitButton } from '@duncit/buttons';
import RhfTextField from '../components/RhfTextField';
import PinnedBottomBar from '../../components/PinnedBottomBar';
import {
  CATEGORIES,
  DEFAULTS,
  type SupportFormValues,
  supportSchema,
} from './schema';
import AttachmentsField from './AttachmentsField';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  initialValues?: Partial<SupportFormValues>;
  loading?: boolean;
  errorMessage?: string | null;
  onSubmit: (values: SupportFormValues) => Promise<void> | void;
}

export default function SupportForm({
  initialValues,
  loading,
  errorMessage,
  onSubmit,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const [status, setStatus] = useState<string | undefined>(undefined);
  const { control, handleSubmit, formState, setValue } = useForm<z.input<typeof supportSchema>, any, SupportFormValues>({
    defaultValues: { ...DEFAULTS, ...initialValues },
    resolver: zodResolver(supportSchema),
    mode: 'onBlur',
  });

  // Name/email (and any attached pod) come from an async `me` query that can
  // resolve AFTER mount. RHF reads defaultValues only once, so sync the
  // auto-filled fields in — otherwise the read-only Name/Email stay empty and
  // Zod silently blocks submit. User-typed fields are left untouched.
  useEffect(() => {
    if (initialValues?.name !== undefined) setValue('name', initialValues.name);
    if (initialValues?.email !== undefined) setValue('email', initialValues.email);
    if (initialValues?.pod_id !== undefined) setValue('pod_id', initialValues.pod_id);
    if (initialValues?.pod_title !== undefined) setValue('pod_title', initialValues.pod_title);
  }, [initialValues?.name, initialValues?.email, initialValues?.pod_id, initialValues?.pod_title, setValue]);

  const accountEmail = useWatch({ control, name: 'email' });

  const submit = handleSubmit(async (values) => {
    setStatus(undefined);
    try {
      await onSubmit(values);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : t('mweb.support.couldNotSubmitPleaseTryAgain'));
    }
  });

  const isSubmitting = formState.isSubmitting;
  const attachedPod = useWatch({ control, name: 'pod_title' });

  return (
    <form data-testid="ticket-form" noValidate onSubmit={submit}>
      <Stack spacing={1.5}>
        {attachedPod ? (
          <Chip
            data-testid="ticket-attached-pod"
            icon={<EventIcon />}
            label={`About pod: ${attachedPod}`}
            variant="outlined"
            color="primary"
            sx={{ alignSelf: 'flex-start', fontWeight: 600 }}
          />
        ) : null}
        <RhfTextField
          control={control}
          name="name"
          data-testid="ticket-name"
          label={t('mweb.support.name')}
          autoComplete="name"
          hint="From your Duncit account"
          slotProps={{ input: { readOnly: true } }}
        />
        {accountEmail && (
          <RhfTextField
            control={control}
            name="email"
            data-testid="ticket-email"
            label={t('mweb.common.email')}
            type="email"
            autoComplete="email"
            hint="From your Duncit account"
            slotProps={{ input: { readOnly: true } }}
          />
        )}
        <Controller
          control={control}
          name="category"
          render={({ field }) => (
            <TextField
              {...field}
              data-testid="ticket-category"
              select
              label={t('mweb.common.category')}
              required
              size="small"
              fullWidth
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <CategoryIcon fontSize="small" />
                    </InputAdornment>
                  ),
                }
              }}
            >
              {CATEGORIES.map((c) => (
                <MenuItem key={c.value} data-testid={`ticket-category-option-${c.value}`} value={c.value}>
                  {c.label}
                </MenuItem>
              ))}
            </TextField>
          )}
        />
        <RhfTextField
          control={control}
          name="subject"
          data-testid="ticket-subject"
          label={t('mweb.common.subject')}
          required
          hint="3–120 characters"
          slotProps={{ input: {
            startAdornment: (
              <InputAdornment position="start">
                <SubjectIcon fontSize="small" />
              </InputAdornment>
            ),
          } }}
        />
        <RhfTextField
          control={control}
          name="message"
          data-testid="ticket-message"
          label="Tell us what's going on"
          required
          hint="At least 10 characters"
          multiline
          minRows={4}
        />

        <Controller
          control={control}
          name="attachments"
          render={({ field }) => (
            <AttachmentsField attachments={field.value ?? []} setAttachments={field.onChange} />
          )}
        />

        {/* Pinned to the foot of the page, and still inside the form it submits. */}
        <PinnedBottomBar testId="ticket-send-bar">
          <Stack spacing={1} sx={{ flex: 1, minWidth: 0 }}>
            {(errorMessage || status) && <Alert data-testid="ticket-error" severity="error">{errorMessage ?? status}</Alert>}
            <DuncitButton
              data-testid="ticket-submit"
              type="submit"
              variant="contained"
              size="large"
              disabled={loading || isSubmitting}
            >
              {loading || isSubmitting ? 'Sending…' : 'Send to support'}
            </DuncitButton>
          </Stack>
        </PinnedBottomBar>
      </Stack>
    </form>
  );
}

export type { SupportFormValues } from './schema';
export { supportSchema } from './schema';
