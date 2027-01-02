import { useState } from 'react';
import { Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { LOGIN_PAGE_APPS, type LoginPageApp, type StudioLoginApp } from '../../login-pages/apps';
import StudioSplashCard from './card';

type StudioEntry = LoginPageApp & { app: StudioLoginApp };

const STUDIO_ENTRIES = LOGIN_PAGE_APPS.filter((entry): entry is StudioEntry => entry.app !== null);

/** Branding > Studio app splash screens: pick an app, edit what it starts on. */
export default function StudioSplashSection() {
  const { t } = useTranslation();
  const [picked, setPicked] = useState<StudioEntry>(STUDIO_ENTRIES[0]);

  return (
    <Stack spacing={2}>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('admin.branding.studioSplashNote')}
      </Typography>
      <ToggleButtonGroup
        size="small"
        exclusive
        aria-label={t('admin.branding.studioSplashPick')}
        value={picked.app}
        onChange={(_event, next: StudioLoginApp | null) => {
          const entry = STUDIO_ENTRIES.find((candidate) => candidate.app === next);
          if (entry) setPicked(entry);
        }}
        sx={{ flexWrap: 'wrap' }}
      >
        {STUDIO_ENTRIES.map((entry) => (
          <ToggleButton key={entry.app} value={entry.app}>
            {t(entry.nameKey)}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      {/* Keyed by the app, so one app's unsaved edits never follow into another. */}
      <StudioSplashCard key={picked.app} app={picked.app} name={t(picked.nameKey)} />
    </Stack>
  );
}
