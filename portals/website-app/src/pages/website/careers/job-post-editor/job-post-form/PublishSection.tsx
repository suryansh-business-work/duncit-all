import { Controller, type Control } from 'react-hook-form';
import { Stack } from '@mui/material';
import { RhfSwitch, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import DateTimeField from '../../../../../components/DateTimeField';
import FormSection from './FormSection';
import type { JobPostFormOutput, JobPostFormValues } from './job-post.types';

interface Props {
  control: Control<JobPostFormValues, unknown, JobPostFormOutput>;
  /** The HR email Careers Settings supplies when this job names none. */
  defaultHrEmail: string;
}

/** When the job stops taking applications, who to contact, and how search engines see it. */
export default function PublishSection({ control, defaultHrEmail }: Readonly<Props>) {
  const { t } = useTranslation();
  const row = { direction: { xs: 'column', sm: 'row' }, spacing: 2 } as const;

  return (
    <>
      <FormSection id="job-section-publish" title={t('websiteApp.careers.sections.publish')}>
        <Controller
          control={control}
          name="apply_by"
          render={({ field: { value, onChange } }) => (
            <DateTimeField label={t('websiteApp.careers.fields.applyBy')} value={value} onChange={onChange} helperText={t('websiteApp.careers.hints.applyBy')} />
          )}
        />
        <RhfSwitch control={control} name="applications_closed" label={t('websiteApp.careers.fields.applicationsClosed')} hint={t('websiteApp.careers.hints.applicationsClosed')} />
        <Stack {...row}>
          <RhfTextField
            control={control}
            name="hr_email"
            type="email"
            label={t('websiteApp.careers.fields.hrEmail')}
            hint={defaultHrEmail ? t('websiteApp.careers.hints.hrEmailDefault', { vars: { email: defaultHrEmail } }) : t('websiteApp.careers.hints.hrEmail')}
          />
          <RhfTextField control={control} name="hr_phone" type="tel" label={t('websiteApp.careers.fields.hrPhone')} hint={t('websiteApp.careers.hints.hrPhone')} />
        </Stack>
        <RhfTextField control={control} name="sort_order" type="number" label={t('websiteApp.careers.fields.sortOrder')} hint={t('websiteApp.careers.hints.sortOrder')} />
        <RhfSwitch control={control} name="is_published" label={t('websiteApp.careers.fields.published')} hint={t('websiteApp.careers.hints.published')} />
      </FormSection>
      <FormSection id="job-section-seo" title={t('websiteApp.careers.sections.seo')}>
        <RhfTextField control={control} name="seo_title" label={t('websiteApp.careers.fields.seoTitle')} hint={t('websiteApp.careers.hints.seoTitle')} />
        <RhfTextField control={control} name="seo_description" label={t('websiteApp.careers.fields.seoDescription')} hint={t('websiteApp.careers.hints.seoDescription')} multiline minRows={2} />
      </FormSection>
    </>
  );
}
