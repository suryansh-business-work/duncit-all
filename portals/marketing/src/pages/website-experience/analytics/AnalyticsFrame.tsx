import { useId, type ReactNode } from 'react';
import { Alert, Checkbox, FormControl, InputLabel, ListItemText, MenuItem, OutlinedInput, Select, Skeleton, Stack, Typography } from '@mui/material';
import { EmptyState } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import AnalyticsFilterBar from '../../analytics-shared/AnalyticsFilterBar';
import { siteNames, SITE_LABEL } from '../copy/words';
import { SITES, type Site } from '../types';
import type { ExperienceWindow } from './useExperienceWindow';

interface Props {
  window: ExperienceWindow;
  error: unknown;
  /** The read has answered. */
  ready: boolean;
  /** Nothing was counted in these days. */
  empty: boolean;
  children: ReactNode;
}

const isSite = (value: string): value is Site => (SITES as readonly string[]).includes(value);

/** Which websites the figures are of. */
function SitePicker({ window }: Readonly<{ window: ExperienceWindow }>) {
  const { t } = useTranslation();
  const labelId = useId();
  const label = t('marketing.websiteExperience.websites');
  return (
    <FormControl size="small" sx={{ minWidth: 220 }}>
      <InputLabel id={labelId} shrink>
        {label}
      </InputLabel>
      <Select
        multiple
        displayEmpty
        labelId={labelId}
        input={<OutlinedInput notched label={label} />}
        value={window.sites}
        onChange={(event) => window.chooseSites([event.target.value].flat().filter(isSite))}
        renderValue={(picked) => siteNames(t, picked) || t('marketing.websiteExperience.allSites')}
        data-testid="analytics-sites"
      >
        {SITES.map((site) => (
          <MenuItem key={site} value={site}>
            <Checkbox size="small" checked={window.sites.includes(site)} />
            <ListItemText primary={t(SITE_LABEL[site])} />
          </MenuItem>
        ))}
      </Select>
    </FormControl>
  );
}

/** The days and the websites above, then loading, what went wrong, nothing counted, or the figures. */
export default function AnalyticsFrame({ window, error, ready, empty, children }: Readonly<Props>) {
  const { t } = useTranslation();
  let body: ReactNode = children;
  if (error) body = <Alert severity="error">{parseApiError(error)}</Alert>;
  else if (!ready) body = <Skeleton variant="rectangular" height={260} sx={{ borderRadius: 1 }} data-testid="analytics-loading" />;
  else if (empty) body = <EmptyState compact title={t('marketing.websiteExperience.analytics.empty')} body={t('marketing.websiteExperience.analytics.emptyText')} />;

  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} useFlexGap sx={{ alignItems: { md: 'center' }, flexWrap: 'wrap' }}>
        <AnalyticsFilterBar range={window.range} showPlatforms={false} />
        <SitePicker window={window} />
      </Stack>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('marketing.websiteExperience.analytics.consent')}
      </Typography>
      {body}
    </Stack>
  );
}
