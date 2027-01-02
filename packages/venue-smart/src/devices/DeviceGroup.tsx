import { Box, List, ListItemButton, ListItemIcon, ListItemText, Stack, Typography } from '@mui/material';
import CameraAltOutlinedIcon from '@mui/icons-material/CameraAltOutlined';
import MemoryOutlinedIcon from '@mui/icons-material/MemoryOutlined';
import PointOfSaleOutlinedIcon from '@mui/icons-material/PointOfSaleOutlined';
import RestaurantOutlinedIcon from '@mui/icons-material/RestaurantOutlined';
import SupervisorAccountOutlinedIcon from '@mui/icons-material/SupervisorAccountOutlined';
import type { VenueDeviceRole } from '@duncit/gql-types';
import { useDateFormat } from '@duncit/app-settings';
import { VENUE_DEVICE_ROLE_COPY } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import { groupedListSx, iconDiscSx } from '../common/phone';
import type { SmartDevice } from './devices.documents';

const ROLE_ICON: Readonly<Record<VenueDeviceRole, typeof CameraAltOutlinedIcon>> = {
  REGISTER: PointOfSaleOutlinedIcon,
  KITCHEN: RestaurantOutlinedIcon,
  CAMERA: CameraAltOutlinedIcon,
  MANAGER: SupervisorAccountOutlinedIcon,
  PROCESSOR: MemoryOutlinedIcon,
};

interface Props {
  titleKey: string;
  devices: readonly SmartDevice[];
  onOpen: (device: SmartDevice) => void;
  testId: string;
}

/** One of the list's two groups under its plain heading; nothing when it is empty. Each row says whether the device is online. */
export default function DeviceGroup({ titleKey, devices, onOpen, testId }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  if (devices.length === 0) return null;
  const seen = (device: SmartDevice) => {
    if (device.online) return t('venueSmartCameras.devices.online');
    if (!device.last_seen_at) return t('venueSmartCameras.devices.neverSeen');
    return t('venueSmartCameras.devices.lastSeen', { vars: { time: formatDateTime(device.last_seen_at) } });
  };
  return (
    <Stack spacing={0.5} data-testid={testId}>
      <Typography variant="h6" component="h2">
        {t(titleKey)}
      </Typography>
      <List disablePadding sx={groupedListSx}>
        {devices.map((device) => {
          const Icon = ROLE_ICON[device.role];
          const role = t(VENUE_DEVICE_ROLE_COPY[device.role].labelKey);
          const line = seen(device);
          return (
            <ListItemButton key={device.id} onClick={() => onOpen(device)} aria-label={`${device.name}, ${role}, ${line}`} data-testid={`device-${device.id}`}>
              <ListItemIcon>
                <Icon color="primary" sx={iconDiscSx} />
              </ListItemIcon>
              <ListItemText primary={device.name} secondary={role} />
              <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                <Box aria-hidden sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: device.online ? 'success.main' : 'action.disabled' }} />
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                  {line}
                </Typography>
              </Stack>
            </ListItemButton>
          );
        })}
      </List>
    </Stack>
  );
}
