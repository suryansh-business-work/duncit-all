import { useQuery } from '@apollo/client/react';
import { Chip, List, ListItem, ListItemIcon, ListItemText, Stack, Typography } from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ErrorOutlinedIcon from '@mui/icons-material/ErrorOutlined';
import CreditCardIcon from '@mui/icons-material/CreditCard';
import KitchenIcon from '@mui/icons-material/Kitchen';
import PrintIcon from '@mui/icons-material/Print';
import TabletAndroidIcon from '@mui/icons-material/TabletAndroid';
import { VENUE_SMART_FLAGS, venuePosOpeningChecks } from '@duncit/utils';
import { useSmartFlags } from '../../common/flags';
import { iconDiscSx, useIsPhone } from '../../common/phone';
import { WEB_DEVICES } from '../../devices/devices.documents';
import type { PosRegister } from '../pos.types';
import { useVenueSmartCopy } from '../shared/copy';

const CHECK_ICON = { kitchen: KitchenIcon, counter: TabletAndroidIcon, printer: PrintIcon, card: CreditCardIcon } as const;

/**
 * Before the till opens: whether the kitchen screen and counter devices are
 * online, and the printer and card machine this till is set up with. Only what
 * the venue uses is listed, and nothing here stops the till from opening.
 */
export default function OpeningChecks({ venueId, register }: Readonly<{ venueId: string; register: PosRegister }>) {
  const { t } = useVenueSmartCopy();
  const { isOn } = useSmartFlags();
  const isPhone = useIsPhone();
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
        {checks.map((check) => {
          const Icon = CHECK_ICON[check.key];
          const mark = check.ok ? <CheckCircleIcon color="success" /> : <ErrorOutlinedIcon color="error" />;
          return (
            // On a phone, the app's row: what it is on a disc, then how it is as a dot pill.
            <ListItem key={check.key} disableGutters divider={isPhone} data-testid={`pos-open-check-${check.key}`}>
              <ListItemIcon sx={{ minWidth: (theme) => theme.spacing(isPhone ? 7 : 4) }}>{isPhone ? <Icon color="primary" sx={iconDiscSx} /> : mark}</ListItemIcon>
              <ListItemText primary={check.label} secondary={isPhone ? null : check.detail} slotProps={{ secondary: { color: check.ok ? 'text.secondary' : 'error' } }} />
              {isPhone ? (
                <Chip size="small" label={check.detail} sx={{ '&::before': { content: '""', width: 8, height: 8, ml: 1, borderRadius: '50%', bgcolor: check.ok ? 'success.main' : 'error.main' } }} />
              ) : null}
            </ListItem>
          );
        })}
      </List>
      {checks.every((check) => check.ok) ? null : (
        <Typography variant="caption" color="text.secondary" data-testid="pos-open-checks-note">
          {t('venueSmartPos.checks.note')}
        </Typography>
      )}
    </Stack>
  );
}
