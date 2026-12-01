import { useId } from 'react';
import { useController, useFormContext } from 'react-hook-form';
import { Checkbox, FormControl, FormControlLabel, FormGroup, FormHelperText, FormLabel } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { SITE_LABEL } from '../../copy/words';
import type { ExperienceFormValues, Site, SiteDef } from '../../types';

/** The websites it is on. One that is taken off takes what was written for it alone with it. */
export default function SitesField({ sites }: Readonly<{ sites: readonly SiteDef[] }>) {
  const { t } = useTranslation();
  const labelId = useId();
  const { control, getValues, setValue } = useFormContext<ExperienceFormValues>();
  const { field, fieldState } = useController({ control, name: 'sites' });

  const toggle = (site: Site, on: boolean) => {
    // In the websites' own order, however they were ticked.
    field.onChange(sites.map((one) => one.site).filter((one) => (one === site ? on : field.value.includes(one))));
    if (on) return;
    getValues('components').forEach((component, index) => {
      const kept = component.site_overrides.filter((override) => override.site !== site);
      if (kept.length < component.site_overrides.length) setValue(`components.${index}.site_overrides`, kept, { shouldDirty: true });
    });
  };

  return (
    <FormControl component="fieldset" error={Boolean(fieldState.error)} required>
      <FormLabel component="legend" id={labelId}>
        {t('marketing.websiteExperience.websites')}
      </FormLabel>
      <FormGroup row aria-labelledby={labelId}>
        {sites.map(({ site, url }, index) => (
          <FormControlLabel
            key={site}
            control={<Checkbox checked={field.value.includes(site)} onChange={(_event, on) => toggle(site, on)} onBlur={field.onBlur} slotProps={{ input: index === 0 ? { ref: field.ref } : {} }} />}
            label={t(SITE_LABEL[site])}
            title={url}
          />
        ))}
      </FormGroup>
      <FormHelperText>{fieldState.error?.message ?? t('marketing.websiteExperience.websitesHint')}</FormHelperText>
    </FormControl>
  );
}
