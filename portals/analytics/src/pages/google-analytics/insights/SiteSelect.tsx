import { MenuItem, TextField } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { GoogleAnalyticsSite, TrackedWebsite } from '@duncit/gql-types';
import { SITE_LABEL_KEYS } from '../google-analytics-copy';

interface Props {
  sites: readonly GoogleAnalyticsSite[];
  value: TrackedWebsite;
  onChange: (site: TrackedWebsite) => void;
}

/** Which Duncit website the insights are of. */
export default function SiteSelect({ sites, value, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const choose = (picked: string) => {
    const row = sites.find((site) => site.site === picked);
    if (row) onChange(row.site);
  };
  return (
    <TextField
      select
      size="small"
      label={t('tech.googleAnalytics.website')}
      value={value}
      onChange={(event) => choose(event.target.value)}
      sx={{ minWidth: 260 }}
      slotProps={{ htmlInput: { 'data-testid': 'google-analytics-website' } }}
    >
      {sites.map((row) => (
        <MenuItem key={row.site} value={row.site}>
          {t(SITE_LABEL_KEYS[row.site])}
        </MenuItem>
      ))}
    </TextField>
  );
}
