import { useState } from 'react';
import { MenuItem, Stack, TextField, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import type { MobileApp } from '../queries';
import PlatformInstalls from './PlatformInstalls';
import { ACTIVE_DAY_CHOICES, DEFAULT_ACTIVE_DAYS } from './queries';

/**
 * Installed versions: per platform, which versions people run against the one
 * the store hands out now, read from Google Play and App Store Connect, with a
 * single push to everyone still behind. Devices report their version from the
 * build that carries it onwards; older builds show as "not reported".
 */
export default function InstalledVersions({ app }: Readonly<{ app: MobileApp }>) {
  const { t } = useTranslation();
  const [activeDays, setActiveDays] = useState<number>(DEFAULT_ACTIVE_DAYS);
  return (
    <Stack spacing={2} data-testid="mobile-app-installs">
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between' }}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('techMobile.installsIntro', { vars: { app: app.name } })}
        </Typography>
        <TextField
          select
          size="small"
          label={t('techMobile.installsWindow')}
          value={activeDays}
          onChange={(event) => setActiveDays(Number(event.target.value))}
          sx={{ minWidth: 180 }}
          slotProps={{ select: { inputProps: { 'data-testid': 'installs-window' } } }}
        >
          {ACTIVE_DAY_CHOICES.map((days) => (
            <MenuItem key={days} value={days}>
              {t('techMobile.installsWindowOption', { vars: { days: String(days) } })}
            </MenuItem>
          ))}
        </TextField>
      </Stack>
      <PlatformInstalls app={app} platform="ANDROID" activeDays={activeDays} />
      <PlatformInstalls app={app} platform="IOS" activeDays={activeDays} />
    </Stack>
  );
}
