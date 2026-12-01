import { useMemo, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, FormControlLabel, LinearProgress, MenuItem, Stack, Switch, TextField } from '@mui/material';
import { EmptyState, SectionCard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import ConflictList from '../../website-experience/conflicts/ConflictList';
import { SITE_LABEL } from '../../website-experience/copy/words';
import { EXPERIENCE_ACTIVE, EXPERIENCE_CONFLICTS, EXPERIENCE_HEALTH, type ActiveData, type ConflictsData, type HealthData } from '../../website-experience/queries';
import type { Site } from '../../website-experience/types';
import { useSites } from '../../website-experience/useExperience';
import { activeItems, placeRows } from './active';
import PlacesTable from './PlacesTable';

/** Everything that would meet on a website, drafts too when they are asked for. */
function Conflicts({ site }: Readonly<{ site: Site }>) {
  const { t } = useTranslation();
  const [drafts, setDrafts] = useState(false);
  const { data, loading, error } = useQuery<ConflictsData>(EXPERIENCE_CONFLICTS, { variables: { site, include_drafts: drafts }, fetchPolicy: 'cache-and-network' });
  const conflicts = data?.websiteExperienceConflicts;
  return (
    <SectionCard
      title={t('marketing.websiteCampaigns.placement.conflicts')}
      subtitle={t('marketing.websiteCampaigns.placement.conflictsText')}
      action={<FormControlLabel control={<Switch checked={drafts} onChange={(_event, on) => setDrafts(on)} />} label={t('marketing.websiteCampaigns.placement.withDrafts')} />}
    >
      {loading && !conflicts && <LinearProgress aria-label={t('marketing.websiteExperience.loading')} />}
      {error && !conflicts && <Alert severity="error">{parseApiError(error)}</Alert>}
      {conflicts?.length === 0 && <EmptyState compact title={t('marketing.websiteCampaigns.placement.noConflicts')} />}
      {conflicts && conflicts.length > 0 && <ConflictList conflicts={conflicts} />}
    </SectionCard>
  );
}

/** Every place of a website: what can go there, what is there on a page now, and what would meet there. */
export default function PlacementsTab() {
  const { t } = useTranslation();
  const { sites, loading, error } = useSites();
  const [picked, setPicked] = useState<Site>('MAIN');
  const [path, setPath] = useState('/');
  const site = sites.find((one) => one.site === picked) ?? sites[0];
  const pages = (site?.pages ?? []).filter(({ dynamic }) => !dynamic);
  const page = (pages.find((one) => one.path === path) ?? pages[0])?.path ?? '';
  const active = useQuery<ActiveData>(EXPERIENCE_ACTIVE, { variables: { site: site?.site ?? picked, path: page || '/' }, skip: !site, fetchPolicy: 'cache-and-network' });
  const health = useQuery<HealthData>(EXPERIENCE_HEALTH);
  const json = active.data?.websiteExperienceActive;
  const rows = useMemo(() => {
    const slots = health.data?.websiteExperienceHealth.find((one) => one.site === site?.site)?.slots ?? [];
    return placeRows(site, activeItems(json), slots);
  }, [health.data, json, site]);

  if (error) return <Alert severity="error">{parseApiError(error)}</Alert>;
  if (loading || !site) return <LinearProgress aria-label={t('marketing.websiteExperience.loading')} />;
  return (
    <Stack spacing={2}>
      <Stack direction="row" spacing={1.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
        <TextField select size="small" label={t('marketing.websiteExperience.website')} value={site.site} onChange={(event) => setPicked(event.target.value as Site)} sx={{ minWidth: 220 }}>
          {sites.map((one) => (
            <MenuItem key={one.site} value={one.site}>
              {t(SITE_LABEL[one.site])}
            </MenuItem>
          ))}
        </TextField>
        <TextField select size="small" label={t('marketing.websiteExperience.page')} value={page} onChange={(event) => setPath(event.target.value)} sx={{ minWidth: 180 }}>
          {pages.map((one) => (
            <MenuItem key={one.path} value={one.path}>
              {one.label}
            </MenuItem>
          ))}
        </TextField>
      </Stack>
      {active.error && <Alert severity="error">{parseApiError(active.error)}</Alert>}
      <PlacesTable rows={rows} />
      <Conflicts site={site.site} />
    </Stack>
  );
}
