import { useFormContext } from 'react-hook-form';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import type { ExperienceFormValues, SiteDef } from '../../types';
import SitesField from '../fields/SitesField';
import { RECORD_LIMITS } from '../record.types';

/** What every record is called and what it is for. Visitors read neither. */
export function NameFields() {
  const { t } = useTranslation();
  const { control } = useFormContext<ExperienceFormValues>();
  return (
    <>
      <RhfTextField control={control} name="name" required label={t('shell.common.name')} hint={t('marketing.websiteExperience.nameHint')} slotProps={{ htmlInput: { maxLength: RECORD_LIMITS.name.max } }} />
      <RhfTextField control={control} name="description" multiline minRows={2} label={t('marketing.websiteExperience.description')} hint={t('marketing.websiteExperience.descriptionHint')} />
    </>
  );
}

/** The websites it is on, and which record wins a place two of them want. */
export function SitesAndPriority({ sites }: Readonly<{ sites: readonly SiteDef[] }>) {
  const { t } = useTranslation();
  const { control } = useFormContext<ExperienceFormValues>();
  const [min, max] = RECORD_LIMITS.priority;
  return (
    <>
      <SitesField sites={sites} />
      <RhfTextField control={control} name="priority" type="number" label={t('marketing.websiteExperience.priority')} hint={t('marketing.websiteExperience.priorityHint')} slotProps={{ htmlInput: { min, max, inputMode: 'numeric' } }} />
    </>
  );
}
