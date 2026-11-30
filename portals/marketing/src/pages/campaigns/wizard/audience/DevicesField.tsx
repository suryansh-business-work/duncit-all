import { Box, FormControl, FormHelperText, FormLabel, ToggleButton, ToggleButtonGroup } from '@mui/material';
import { PlatformIcons } from '@duncit/ui';
import { CAMPAIGN_DEVICES } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { deviceLabel } from '../../labels';
import type { CampaignDevice } from '../../queries';

export interface DevicesFieldProps {
  value: readonly CampaignDevice[];
  error?: string;
  disabled?: boolean;
  onChange: (devices: CampaignDevice[]) => void;
}

/** Where an app campaign is shown: the mobile website, Android, iOS, or several of them. */
export default function DevicesField({ value, error, disabled, onChange }: Readonly<DevicesFieldProps>) {
  const { t } = useTranslation();
  return (
    <FormControl component="fieldset" error={Boolean(error)} disabled={disabled}>
      <FormLabel component="legend" sx={{ mb: 1 }}>
        {t('marketing.campaigns.device.label')}
      </FormLabel>
      <ToggleButtonGroup
        value={value}
        disabled={disabled}
        onChange={(_event, devices: CampaignDevice[]) => onChange(devices)}
        aria-label={t('marketing.campaigns.device.label')}
      >
        {CAMPAIGN_DEVICES.map((device) => (
          <ToggleButton key={device} value={device} sx={{ gap: 1 }}>
            {/* Named by the text beside it. */}
            <Box component="span" aria-hidden sx={{ display: 'inline-flex' }}>
              <PlatformIcons platforms={[device]} />
            </Box>
            {deviceLabel(t, device)}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      <FormHelperText>{error ?? t('marketing.campaigns.device.hint')}</FormHelperText>
    </FormControl>
  );
}
