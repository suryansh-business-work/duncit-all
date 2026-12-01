import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, MenuItem, Stack, TextField } from '@mui/material';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { siteNames, SITE_LABEL } from '../../website-experience/copy/words';
import TemplateGrid from '../../website-experience/templates/TemplateGrid';
import { SITES, type Site } from '../../website-experience/types';
import { OBJECTIVE_LABEL } from '../copy';
import { WEBSITE_CAMPAIGN_TEMPLATES, type CampaignTemplatesData } from '../queries';
import { CAMPAIGN_SYSTEM } from '../system';

/** Starting points for a campaign, all of them or those of one website. */
export default function CampaignTemplates({ canCreate }: Readonly<{ canCreate: boolean }>) {
  const { t } = useTranslation();
  const [site, setSite] = useState<Site | ''>('');
  const { data, error } = useQuery<CampaignTemplatesData>(WEBSITE_CAMPAIGN_TEMPLATES, { variables: { site: site || null } });
  const templates = data?.websiteCampaignTemplates.map(({ key, name, description, objective, sites, components }) => ({
    key,
    name,
    description,
    about: [t(OBJECTIVE_LABEL[objective]), siteNames(t, sites)].filter(Boolean).join(' · '),
    components,
  }));

  return (
    <Stack spacing={2}>
      <TextField select size="small" label={t('marketing.websiteExperience.website')} value={site} onChange={(event) => setSite(event.target.value as Site | '')} slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }} sx={{ maxWidth: 280 }}>
        <MenuItem value="">{t('marketing.websiteExperience.allSites')}</MenuItem>
        {SITES.map((one) => (
          <MenuItem key={one} value={one}>
            {t(SITE_LABEL[one])}
          </MenuItem>
        ))}
      </TextField>
      {error && !data ? <Alert severity="error">{parseApiError(error)}</Alert> : <TemplateGrid templates={templates} path={CAMPAIGN_SYSTEM.path} canCreate={canCreate} />}
    </Stack>
  );
}
