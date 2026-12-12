import { Controller, type Control } from 'react-hook-form';
import { Stack } from '@mui/material';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { SingleImageUploadField } from '@duncit/media-picker';
import { useTranslation } from '@duncit/shell';
import { EMPLOYMENT_TYPE_KEYS, WORK_MODE_KEYS, optionsOf } from '../../labels';
import FormSection from './FormSection';
import type { JobPostFormOutput, JobPostFormValues } from './job-post.types';

interface Props {
  control: Control<JobPostFormValues, unknown, JobPostFormOutput>;
}

/** What the role is: the part the careers list shows. */
export default function RoleSection({ control }: Readonly<Props>) {
  const { t } = useTranslation();
  const row = { direction: { xs: 'column', sm: 'row' }, spacing: 2 } as const;

  return (
    <FormSection id="job-section-role" title={t('websiteApp.careers.sections.role')}>
      <RhfTextField control={control} name="title" label={t('websiteApp.careers.fields.title')} required />
      <RhfTextField control={control} name="slug" label={t('websiteApp.careers.fields.slug')} hint={t('websiteApp.careers.hints.slug')} />
      <Stack {...row}>
        <RhfTextField control={control} name="department" label={t('websiteApp.careers.fields.department')} required />
        <RhfTextField control={control} name="location" label={t('websiteApp.careers.fields.location')} required />
      </Stack>
      <Stack {...row}>
        <RhfSelect control={control} name="employment_type" label={t('websiteApp.careers.fields.employmentType')} options={optionsOf(EMPLOYMENT_TYPE_KEYS, t)} required />
        <RhfSelect control={control} name="work_mode" label={t('websiteApp.careers.fields.workMode')} options={optionsOf(WORK_MODE_KEYS, t)} required />
      </Stack>
      <RhfTextField control={control} name="summary" label={t('websiteApp.careers.fields.summary')} hint={t('websiteApp.careers.hints.summary')} multiline minRows={2} required />
      <Controller
        control={control}
        name="image_url"
        render={({ field: { value, onChange }, fieldState }) => (
          <SingleImageUploadField
            variant="url-adornment"
            label={t('websiteApp.careers.fields.image')}
            value={value}
            onChange={onChange}
            folder="/website/careers"
            error={!!fieldState.error}
            helperText={fieldState.error?.message}
          />
        )}
      />
    </FormSection>
  );
}
