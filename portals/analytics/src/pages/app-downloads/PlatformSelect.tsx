import { MenuItem, TextField } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { PLATFORM_LABEL } from './labels';
import { parsePlatform } from './usePlatformParam';
import type { DownloadPlatform } from './queries';

const BOTH = 'BOTH';

interface Props {
  value: DownloadPlatform | null;
  onChange: (next: DownloadPlatform | null) => void;
}

/** Both platforms, Android or iOS — narrows the summary and the tables below the dashboard. */
export default function PlatformSelect({ value, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <TextField
      select
      size="small"
      label={t('analytics.appDownloads.platform.label')}
      value={value ?? BOTH}
      onChange={(event) => onChange(parsePlatform(event.target.value))}
      sx={{ minWidth: 160 }}
      slotProps={{ htmlInput: { 'data-testid': 'app-downloads-platform' } }}
    >
      <MenuItem value={BOTH}>{t('analytics.appDownloads.platform.both')}</MenuItem>
      <MenuItem value="ANDROID">{t(PLATFORM_LABEL.ANDROID)}</MenuItem>
      <MenuItem value="IOS">{t(PLATFORM_LABEL.IOS)}</MenuItem>
    </TextField>
  );
}
