import { Alert, Chip, Stack, Typography } from '@mui/material';
import { formatDay } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { STATE_LABEL, figureText } from '../../../../analytics/src/pages/app-downloads/labels';
import { countryName } from '../../../../analytics/src/pages/entity-analytics/slice-label';
import type { LiveUsersDashboard } from './documents';
import { count } from './format';
import { PLATFORM_LABEL } from './labels';

/** The most countries listed; the rest are in App Downloads. */
const TOP_COUNTRIES = 8;

/**
 * The stores' official downloads over the period's store days, each with its
 * state, and downloads by country. Kept apart from registrations on purpose:
 * the stores publish one to three days late.
 */
export default function DownloadsPanel({ dashboard }: Readonly<{ dashboard: LiveUsersDashboard }>) {
  const { t, locale } = useTranslation();
  const { downloads } = dashboard;
  if (!downloads) {
    const key = dashboard.scoped ? 'admin.liveUsers.downloads.scoped' : 'admin.liveUsers.downloads.mweb';
    return (
      <Alert severity="info" data-testid="live-downloads-none">
        {t(key)}
      </Alert>
    );
  }
  const { range } = downloads;
  const byCountry = new Map<string, number>();
  range.countries.forEach((slice) => byCountry.set(slice.key, (byCountry.get(slice.key) ?? 0) + slice.value));
  const countries = [...byCountry.entries()].sort((a, b) => b[1] - a[1]).slice(0, TOP_COUNTRIES);

  return (
    <Stack spacing={1.5} data-testid="live-downloads">
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('admin.liveUsers.downloads.period', { vars: { from: formatDay(range.from), to: formatDay(range.to) } })}
      </Typography>
      {range.platforms.map(({ platform, store }) => (
        <Stack key={platform} direction="row" spacing={1} sx={{ alignItems: 'center' }} data-testid={`live-downloads-${platform.toLowerCase()}`}>
          <Typography variant="body2" sx={{ flex: 1 }}>
            {t(PLATFORM_LABEL[platform])}
          </Typography>
          <Typography variant="h6" component="span">
            {figureText(store, 'downloads', t, count) || count(null)}
          </Typography>
          <Chip size="small" variant="outlined" label={t(STATE_LABEL[store.state])} />
        </Stack>
      ))}
      <Typography variant="subtitle2">{t('admin.liveUsers.downloads.countries')}</Typography>
      {countries.length === 0 ? (
        <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="live-downloads-no-countries">
          {t('admin.liveUsers.downloads.noCountries')}
        </Typography>
      ) : (
        <Stack component="ul" spacing={0.75} sx={{ listStyle: 'none', p: 0, m: 0 }}>
          {countries.map(([code, value]) => (
            <Stack component="li" key={code} direction="row" sx={{ justifyContent: 'space-between' }}>
              <Typography variant="body2">{countryName(code, locale)}</Typography>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                {count(value)}
              </Typography>
            </Stack>
          ))}
        </Stack>
      )}
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('admin.liveUsers.downloads.note')}
      </Typography>
    </Stack>
  );
}
