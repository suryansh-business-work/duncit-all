import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Box, Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { MAX_REASON, MIN_REASON } from '../../common/reason-form';
import { EMPTY_EXCLUSIONS, MAX_NAME, exclusionsSchema, type ExclusionsValues } from './exclusions-form.types';

const FIELDS = [
  { name: 'add_screens', label: 'analytics.clickstream.exclusions.addScreens' },
  { name: 'remove_screens', label: 'analytics.clickstream.exclusions.removeScreens' },
  { name: 'add_components', label: 'analytics.clickstream.exclusions.addComponents' },
  { name: 'remove_components', label: 'analytics.clickstream.exclusions.removeComponents' },
] as const;

/** Screens and components nothing is collected on: some to add, some to lift, with a reason. */
export default function ExclusionsForm({ busy, onSubmit }: Readonly<{ busy: boolean; onSubmit: (values: ExclusionsValues) => Promise<boolean> }>) {
  const { t } = useTranslation();
  const { control, handleSubmit, reset } = useForm<ExclusionsValues>({
    defaultValues: EMPTY_EXCLUSIONS,
    resolver: zodResolver(
      exclusionsSchema({
        nothing: t('analytics.clickstream.exclusions.nothing'),
        both: t('analytics.clickstream.exclusions.both'),
        tooLong: t('analytics.clickstream.exclusions.tooLong', { vars: { max: MAX_NAME } }),
        reasonRequired: t('analytics.clickstream.reason.required', { vars: { min: MIN_REASON } }),
        reasonTooLong: t('analytics.clickstream.reason.tooLong', { vars: { max: MAX_REASON } }),
      })
    ),
    mode: 'onSubmit',
  });
  const submit = async (values: ExclusionsValues) => {
    if (await onSubmit(values)) reset(EMPTY_EXCLUSIONS);
  };
  return (
    <form onSubmit={handleSubmit(submit)} noValidate data-testid="clickstream-exclusions-form">
      <Stack spacing={2}>
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' } }}>
          {FIELDS.map((field) => (
            <RhfTextField<ExclusionsValues>
              key={field.name}
              control={control}
              name={field.name}
              multiline
              minRows={2}
              label={t(field.label)}
              hint={t('analytics.clickstream.exclusions.listHint')}
              slotProps={{ htmlInput: { 'data-testid': `clickstream-exclusions-${field.name}` } }}
            />
          ))}
        </Box>
        <RhfTextField<ExclusionsValues> control={control} name="reason" required label={t('analytics.clickstream.reason.label')} slotProps={{ htmlInput: { maxLength: MAX_REASON, 'data-testid': 'clickstream-exclusions-reason' } }} />
        <DuncitButton type="submit" variant="contained" loading={busy} sx={{ alignSelf: 'flex-start' }} data-testid="clickstream-exclusions-save">
          {t('analytics.clickstream.action.save')}
        </DuncitButton>
      </Stack>
    </form>
  );
}
