import { Box, Stack } from '@mui/material';
import { EM_DASH } from '@duncit/table';
import { PlatformIcons } from '@duncit/ui';
import { CAMPAIGN_DEVICES } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { deviceLabel } from '../../labels';
import type { CampaignDevice } from '../../queries';

/** Devices by icon and by name, always in the same order. */
export default function DeviceList({ devices }: Readonly<{ devices: readonly CampaignDevice[] }>) {
  const { t } = useTranslation();
  const named = CAMPAIGN_DEVICES.filter((device) => devices.includes(device));
  if (named.length === 0) return <>{EM_DASH}</>;
  return (
    <Stack component="span" direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
      {/* Named by the text beside it. */}
      <Box component="span" aria-hidden sx={{ display: 'inline-flex' }}>
        <PlatformIcons platforms={named} />
      </Box>
      <span>{named.map((device) => deviceLabel(t, device)).join(', ')}</span>
    </Stack>
  );
}
