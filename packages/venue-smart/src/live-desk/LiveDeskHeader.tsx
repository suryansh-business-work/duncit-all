import { Chip, Stack, Typography } from '@mui/material';
import CircleIcon from '@mui/icons-material/FiberManualRecord';
import { useDateFormat } from '@duncit/app-settings';
import { useFloorCopy } from '../common/copy';

/** Today's date in the business zone and a Live chip: the desk shows the venue as it is now, and says so. */
export default function LiveDeskHeader() {
  const { t } = useFloorCopy();
  const fmt = useDateFormat({ timeZoneAware: true });
  return (
    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', justifyContent: 'flex-end' }}>
      <Typography sx={{ color: 'text.secondary' }} data-testid="live-date">
        {fmt.formatDate(fmt.now().toISOString())}
      </Typography>
      <Chip color="success" variant="outlined" icon={<CircleIcon />} label={t('venueSmartWebFloor.liveDesk.live')} data-testid="live-chip" />
    </Stack>
  );
}
