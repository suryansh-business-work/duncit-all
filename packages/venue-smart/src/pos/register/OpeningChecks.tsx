import { useQuery } from '@apollo/client/react';
import { List, ListItem, ListItemIcon, ListItemText, Stack, Typography } from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ErrorOutlinedIcon from '@mui/icons-material/ErrorOutlined';
import { VENUE_SMART_FLAGS, venuePosOpeningChecks } from '@duncit/utils';
import { useSmartFlags } from '../../common/flags';
import { WEB_DEVICES } from '../../devices/devices.documents';
import type { PosRegister } from '../pos.types';
import { useVenueSmartCopy } from '../shared/copy';

/**
 * Before the till opens: whether the kitchen screen and counter devices are
 * online, and the printer and card machine this till is set up with. Only what
 * the venue uses is listed, and nothing here stops the till from opening.
 */
export default function OpeningChecks({ venueId, register }: Readonly<{ venueId: string; register: PosRegister }>) {
  const { t } = useVenueSmartCopy();
  const { isOn } = useSmartFlags();
  const { data } = useQuery(WEB_DEVICES, { variables: { venue_id: venueId }, skip: !isOn(VENUE_SMART_FLAGS.DEVICES), fetchPolicy: 'cache-and-network' });
  const paired = data ? [...data.venueDevices.management, ...data.venueDevices.local_ai] : [];
  const checks = venuePosOpeningChecks(t, paired, register.settings);
  if (checks.length === 0) return null;
  return (
    <Stack data-testid="pos-open-checks">
      <Typography variant="subtitle2" component="h3">
        {t('venueSmartPos.checks.title')}
      </Typography>
      <List dense disablePadding>
        {checks.map((check) => (
          <ListItem key={check.key} disableGutters data-testid={`pos-open-check-${check.key}`}>
            <ListItemIcon sx={{ minWidth: (theme) => theme.spacing(4) }}>{check.ok ? <CheckCircleIcon color="success" /> : <ErrorOutlinedIcon color="error" />}</ListItemIcon>
            <ListItemText primary={check.label} secondary={check.detail} slotProps={{ secondary: { color: check.ok ? 'text.secondary' : 'error' } }} />
          </ListItem>
        ))}
      </List>
      {checks.every((check) => check.ok) ? null : (
        <Typography variant="caption" color="text.secondary" data-testid="pos-open-checks-note">
          {t('venueSmartPos.checks.note')}
        </Typography>
      )}
    </Stack>
  );
}
