import { useMemo } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Stack, Typography } from '@mui/material';
import SaveIcon from '@mui/icons-material/SaveOutlined';
import { DuncitButton } from '@duncit/buttons';
import { RhfSwitch, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import type { CareerSettingsValues } from '../../queries';
import {
  careerSettingsSchema,
  toCareerSettingsValues,
  type CareerSettingsFormOutput,
  type CareerSettingsFormValues,
} from './career-settings.types';

interface Props {
  settings: CareerSettingsValues;
  submitting: boolean;
  errorMessage: string | null;
  onSubmit: (values: CareerSettingsFormOutput) => void;
}

const SWITCHES = [
  ['notify_hr_on_application', 'websiteApp.careers.settings.notifyHr', 'websiteApp.careers.settings.notifyHrHint'],
  ['require_phone', 'websiteApp.careers.settings.requirePhone', 'websiteApp.careers.settings.requirePhoneHint'],
  ['require_resume', 'websiteApp.careers.settings.requireResume', 'websiteApp.careers.settings.requireResumeHint'],
  ['show_applicant_count', 'websiteApp.careers.settings.showApplicantCount', 'websiteApp.careers.settings.showApplicantCountHint'],
  ['show_closed_jobs', 'websiteApp.careers.settings.showClosedJobs', 'websiteApp.careers.settings.showClosedJobsHint'],
] as const;

/** Who applicants can reach, and the rules every job post follows. */
export default function CareerSettingsForm({ settings, submitting, errorMessage, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(() => careerSettingsSchema((key, options) => t(key, options)), [t]);
  const { control, handleSubmit } = useForm<CareerSettingsFormValues, unknown, CareerSettingsFormOutput>({
    defaultValues: toCareerSettingsValues(settings),
    resolver: zodResolver(schema) as Resolver<CareerSettingsFormValues, unknown, CareerSettingsFormOutput>,
    mode: 'onTouched',
  });
  const heading = { variant: 'subtitle1', component: 'h2', sx: { fontWeight: 700 } } as const;

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <Stack spacing={1} sx={{ maxWidth: 560 }}>
        <Typography {...heading}>{t('websiteApp.careers.settings.contactHeading')}</Typography>
        <RhfTextField control={control} name="hr_email" type="email" label={t('websiteApp.careers.settings.hrEmail')} hint={t('websiteApp.careers.settings.hrEmailHint')} required />
        <RhfTextField control={control} name="hr_name" label={t('websiteApp.careers.settings.hrName')} hint={t('websiteApp.careers.settings.hrNameHint')} />
        <RhfTextField control={control} name="hr_phone" type="tel" label={t('websiteApp.careers.settings.hrPhone')} hint={t('websiteApp.careers.settings.hrPhoneHint')} />
        <Typography {...heading}>{t('websiteApp.careers.settings.rulesHeading')}</Typography>
        <RhfTextField
          control={control}
          name="default_expiry_days"
          type="number"
          label={t('websiteApp.careers.settings.expiryDays')}
          hint={t('websiteApp.careers.settings.expiryDaysHint')}
          slotProps={{ htmlInput: { min: 0, step: 1 } }}
        />
        <RhfTextField control={control} name="country_code" label={t('websiteApp.careers.settings.countryCode')} hint={t('websiteApp.careers.settings.countryCodeHint')} />
        {SWITCHES.map(([name, labelKey, hintKey]) => (
          <RhfSwitch key={name} control={control} name={name} label={t(labelKey)} hint={t(hintKey)} />
        ))}
        {errorMessage && <Alert severity="error">{errorMessage}</Alert>}
        <div>
          <DuncitButton type="submit" variant="contained" startIcon={<SaveIcon />} loading={submitting}>
            {t('shell.common.save')}
          </DuncitButton>
        </div>
      </Stack>
    </form>
  );
}
