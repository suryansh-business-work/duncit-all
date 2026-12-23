import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, MenuItem, Stack, TextField } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { DuncitTabs, tabPanelProps, useTabParam } from '@duncit/tabs';
import { PageHeader } from '@duncit/ui';
import BannerTable from './BannerTable';
import { WEBSITE_BANNER_SITES, type BannerKind, type WebsiteBannerSitesData } from './queries';

const B = 'websiteApp.banners';
const ID_PREFIX = 'website-banners';
/** How far back the counts reach; the server takes 7 to 400 days. */
const DAY_CHOICES = [7, 30, 90, 365] as const;

/** Website › Banners: top strips and page banners on the four websites, each with its tracking id and counts. */
export default function BannersPage() {
  const { t } = useTranslation();
  const [days, setDays] = useState<number>(30);
  const sites = useQuery<WebsiteBannerSitesData>(WEBSITE_BANNER_SITES, { fetchPolicy: 'cache-first' });
  const tabs = useTabParam<BannerKind>({
    items: [
      { value: 'STRIP', label: t(`${B}.tabStrips`) },
      { value: 'PAGE', label: t(`${B}.tabPages`) },
    ],
    fallback: 'STRIP',
  });
  const allSites = sites.data?.websiteBannerSites ?? [];

  return (
    <Stack spacing={2}>
      <PageHeader
        title={t(`${B}.title`)}
        subtitle={t(`${B}.subtitle`)}
        titleWeight={700}
        actions={
          <TextField select size="small" label={t(`${B}.days`)} value={days} onChange={(event) => setDays(Number(event.target.value))} sx={{ minWidth: 160 }}>
            {DAY_CHOICES.map((choice) => (
              <MenuItem key={choice} value={choice}>
                {t(`${B}.daysOption`, { vars: { days: choice } })}
              </MenuItem>
            ))}
          </TextField>
        }
      />
      <Alert severity="info">{t(`${B}.consentNote`)}</Alert>
      {sites.error && <Alert severity="error">{t(`${B}.sitesFailed`)}</Alert>}
      <DuncitTabs {...tabs} idPrefix={ID_PREFIX} aria-label={t(`${B}.title`)} />
      <div {...tabPanelProps(ID_PREFIX, tabs.value)}>
        <BannerTable key={tabs.value} kind={tabs.value} days={days} allSites={allSites} />
      </div>
    </Stack>
  );
}
