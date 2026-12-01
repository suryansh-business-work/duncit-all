import { useState } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import { Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { SITE_LABEL } from '../copy/words';
import type { ComponentDef, ExperienceFormValues, FieldValues, Site } from '../types';
import OverrideFields from './OverrideFields';
import RegistryFields from './RegistryFields';

interface Props {
  /** Where the component stands in the form. */
  index: number;
  def: ComponentDef;
  folder: string;
}

const NONE: FieldValues = {};

/** What one website shows otherwise. */
function SiteFields({ index, def, folder, site }: Readonly<Props & { site: Site }>) {
  const { t } = useTranslation();
  const { control, setValue } = useFormContext<ExperienceFormValues>();
  const base = useWatch({ control, name: `components.${index}.values` });
  const overrides = useWatch({ control, name: `components.${index}.site_overrides` });
  const found = overrides.findIndex((override) => override.site === site);
  const at = found === -1 ? overrides.length : found;

  const change = (values: FieldValues) => {
    const others = overrides.filter((override) => override.site !== site);
    const kept = { site, values };
    const next = found === -1 ? [...others, kept] : overrides.map((override) => (override.site === site ? kept : override));
    setValue(`components.${index}.site_overrides`, Object.keys(values).length > 0 ? next : others, { shouldDirty: true });
  };

  return (
    <OverrideFields
      prefix={`components.${index}.site_overrides.${at}.values`}
      def={def}
      base={base}
      values={overrides[at]?.values ?? NONE}
      folder={folder}
      emptyText={t('marketing.websiteExperience.override.sameOnSite', { vars: { site: t(SITE_LABEL[site]) } })}
      onChange={change}
    />
  );
}

/** What a component says and shows: the same everywhere, and what differs on one of the chosen websites. */
export default function ComponentForm({ index, def, folder }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control } = useFormContext<ExperienceFormValues>();
  const sites = useWatch({ control, name: 'sites' });
  const [scope, setScope] = useState<Site | 'ALL'>('ALL');
  // A website that was taken off has nothing to write for.
  const site = sites.find((one) => one === scope);

  return (
    <Stack spacing={2} data-testid={`component-content-${index}`}>
      {sites.length > 1 && (
        <Stack spacing={0.5}>
          <ToggleButtonGroup
            exclusive
            size="small"
            value={site ?? 'ALL'}
            onChange={(_event, next: Site | 'ALL' | null) => setScope(next ?? 'ALL')}
            aria-label={t('marketing.websiteExperience.override.scope')}
            sx={{ flexWrap: 'wrap' }}
          >
            <ToggleButton value="ALL">{t('marketing.websiteExperience.allSites')}</ToggleButton>
            {sites.map((one) => (
              <ToggleButton key={one} value={one}>
                {t(SITE_LABEL[one])}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t('marketing.websiteExperience.override.hint')}
          </Typography>
        </Stack>
      )}
      {site ? <SiteFields key={site} index={index} def={def} folder={folder} site={site} /> : <RegistryFields index={index} def={def} folder={folder} />}
    </Stack>
  );
}
