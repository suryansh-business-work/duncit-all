import type { Control } from 'react-hook-form';
import { Stack } from '@mui/material';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { SALARY_PERIOD_KEYS, optionsOf } from '../../labels';
import FormSection from './FormSection';
import type { JobPostFormOutput, JobPostFormValues } from './job-post.types';

interface Props {
  control: Control<JobPostFormValues, unknown, JobPostFormOutput>;
}

export default function PaySection({ control }: Readonly<Props>) {
  const { t } = useTranslation();
  const row = { direction: { xs: 'column', sm: 'row' }, spacing: 2 } as const;
  const numeric = { type: 'number', slotProps: { htmlInput: { min: 0, step: 1 } } } as const;

  return (
    <FormSection id="job-section-pay" title={t('websiteApp.careers.sections.pay')}>
      <Stack {...row}>
        <RhfTextField control={control} name="experience_min" label={t('websiteApp.careers.fields.experienceMin')} {...numeric} />
        <RhfTextField control={control} name="experience_max" label={t('websiteApp.careers.fields.experienceMax')} {...numeric} />
        <RhfTextField control={control} name="openings" label={t('websiteApp.careers.fields.openings')} {...numeric} />
      </Stack>
      <RhfTextField control={control} name="education" label={t('websiteApp.careers.fields.education')} />
      <Stack {...row}>
        <RhfTextField control={control} name="salary_min" label={t('websiteApp.careers.fields.salaryMin')} {...numeric} />
        <RhfTextField control={control} name="salary_max" label={t('websiteApp.careers.fields.salaryMax')} {...numeric} />
      </Stack>
      <Stack {...row}>
        <RhfTextField control={control} name="salary_currency" label={t('websiteApp.careers.fields.salaryCurrency')} />
        <RhfSelect control={control} name="salary_period" label={t('websiteApp.careers.fields.salaryPeriod')} options={optionsOf(SALARY_PERIOD_KEYS, t)} />
      </Stack>
      <RhfSwitch control={control} name="show_salary" label={t('websiteApp.careers.fields.showSalary')} hint={t('websiteApp.careers.hints.showSalary')} />
    </FormSection>
  );
}
