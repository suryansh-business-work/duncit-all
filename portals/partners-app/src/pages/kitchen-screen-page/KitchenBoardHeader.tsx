import { Alert, Box, Chip, Stack, Typography } from '@mui/material';
import FullscreenIcon from '@mui/icons-material/Fullscreen';
import FullscreenExitIcon from '@mui/icons-material/FullscreenExit';
import LogoutIcon from '@mui/icons-material/Logout';
import RestaurantMenuIcon from '@mui/icons-material/RestaurantMenu';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { formatCount, kitchenMoney, venueKitchenRoleLabel, type VenueKitchenBoard } from '@duncit/utils';
import { useFullscreen } from './useScreenControls';

interface Props {
  board: VenueKitchenBoard;
  offline: boolean;
  onSignOut: () => void;
}

/** The venue and the screen's role, whether it is live, today's numbers for the owner, and the two buttons. */
export default function KitchenBoardHeader({ board, offline, onSignOut }: Readonly<Props>) {
  const { t } = useTranslation();
  const fullscreen = useFullscreen();
  const role = venueKitchenRoleLabel(t, board.role);
  const today = board.today
    ? [
        { key: 'orders', label: t('venueFoodOwner.board.todayOrders'), value: formatCount(board.today.orders) },
        { key: 'served', label: t('venueFoodOwner.board.todayServed'), value: formatCount(board.today.served) },
        {
          key: 'revenue',
          label: t('venueFoodOwner.board.todayRevenue'),
          value: kitchenMoney(board.today.revenue, board.today.currency_symbol),
        },
      ]
    : [];

  return (
    <Stack component="header" spacing={2}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ alignItems: { md: 'center' }, justifyContent: 'space-between' }}>
        <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
          <RestaurantMenuIcon color="primary" sx={{ fontSize: (theme) => theme.typography.h2.fontSize }} aria-hidden />
          <Box>
            <Typography variant="h3" component="h1" sx={{ fontWeight: 'fontWeightBold' }}>
              {board.venue_name}
            </Typography>
            <Chip label={t('venueFoodOwner.board.roleScreen', { vars: { role } })} color="primary" sx={{ typography: 'h6', height: 'auto', py: 0.5 }} />
          </Box>
        </Stack>
        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }} useFlexGap>
          {fullscreen.supported ? (
            <DuncitButton
              variant="outlined"
              size="large"
              startIcon={fullscreen.on ? <FullscreenExitIcon /> : <FullscreenIcon />}
              onClick={fullscreen.toggle}
              aria-pressed={fullscreen.on}
              data-testid="kitchen-fullscreen"
            >
              {t(fullscreen.on ? 'venueFoodOwner.board.exitFullscreen' : 'venueFoodOwner.board.fullscreen')}
            </DuncitButton>
          ) : null}
          <DuncitButton variant="outlined" color="inherit" size="large" startIcon={<LogoutIcon />} onClick={onSignOut} data-testid="kitchen-sign-out">
            {t('venueFoodOwner.board.signOut')}
          </DuncitButton>
        </Stack>
      </Stack>
      {today.length > 0 ? (
        <Stack direction="row" spacing={2} useFlexGap sx={{ flexWrap: 'wrap' }} data-testid="kitchen-today">
          {today.map((tile) => (
            <Box key={tile.key} sx={{ px: 2, py: 1, borderRadius: 2, bgcolor: 'background.paper', border: 1, borderColor: 'divider' }}>
              <Typography variant="body1" color="text.secondary">
                {tile.label}
              </Typography>
              <Typography variant="h4" component="p" sx={{ fontWeight: 'fontWeightBold' }}>
                {tile.value}
              </Typography>
            </Box>
          ))}
        </Stack>
      ) : null}
      <Alert severity={offline ? 'warning' : 'success'} variant="outlined" sx={{ typography: 'h6' }} data-testid="kitchen-live">
        {t(offline ? 'venueFoodOwner.board.offline' : 'venueFoodOwner.board.live')}
      </Alert>
    </Stack>
  );
}
