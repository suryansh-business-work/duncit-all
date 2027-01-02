import type { Control } from 'react-hook-form';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import FormSection from './FormSection';
import type { JobPostFormOutput, JobPostFormValues } from './job-post.types';

interface Props {
  control: Control<JobPostFormValues, unknown, JobPostFormOutput>;
}

/** Each becomes a bulleted list on the job page. */
const LISTS = [
  ['responsibilities', 'websiteApp.careers.fields.responsibilities'],
  ['requirements', 'websiteApp.careers.fields.requirements'],
  ['nice_to_have', 'websiteApp.careers.fields.niceToHave'],
  ['skills', 'websiteApp.careers.fields.skills'],
  ['benefits', 'websiteApp.careers.fields.benefits'],
] as const;

export default function DescriptionSection({ control }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <FormSection id="job-section-details" title={t('websiteApp.careers.sections.details')}>
      <RhfTextField control={control} name="description" label={t('websiteApp.careers.fields.description')} hint={t('websiteApp.careers.fields.descriptionHint')} multiline minRows={6} required />
      {LISTS.map(([name, labelKey]) => (
        <RhfTextField
          key={name}
          control={control}
          name={name}
          label={t(labelKey)}
          hint={t('websiteApp.careers.hints.onePerLine')}
          multiline
          minRows={3}
        />
      ))}
    </FormSection>
  );
}
