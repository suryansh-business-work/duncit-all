import { Box, Skeleton, Stack, Typography, useTheme } from '@mui/material';
import { spacing } from '@duncit/auth-tokens';
import MonetizationOnIcon from '@mui/icons-material/MonetizationOn';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { COIN_DESTINATION } from './profileSections';
import { SURFACE_SX } from '../../../theme';
import { COIN_GOLD_TINT, coinGold } from '../../../theme/coinGold';
import { useTranslation } from '../../../i18n/useTranslation';
import { useUserInfo } from '../../../user-info/useUserInfo';

/** The full-width Duncit Coin card — the coin's own gold glyph, the earn-back
 * caption, the balance in the accent colour and the way into the ledger. User
 * mode only. Native twin: Sidebar/SidebarDuncitCoinCard. */
export default function DuncitCoinCard({ onNavigate }: Readonly<{ onNavigate: (to: string) => void }>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const gold = coinGold(theme.palette.mode);
  // Read from USER_INFO, not asked for: the balance is re-read after the
  // actions that move it (refreshCoinBalance), never on opening the menu.
  // A balance of 0 is a real answer, so it must not be what the card shows
  // while the query is still deciding — it would tick up a beat later.
  const { coinBalance, loading: pending } = useUserInfo();
  const balance = coinBalance?.balance ?? 0;
  const earnPct = coinBalance?.earn_pct ?? 0;

  return (
    <Box sx={{ px: `${spacing.screen}px`, pb: 1.5 }}>
      <Stack
        data-testid="sidebar-duncit-coin"
        direction="row"
        spacing={1.5}
        onClick={() => onNavigate(COIN_DESTINATION.to)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onNavigate(COIN_DESTINATION.to);
          }
        }}
        sx={{
          ...SURFACE_SX,
          p: 2,
          alignItems: 'center',
          cursor: 'pointer',
          transition: 'border-color 160ms ease',
          '&:hover': { borderColor: gold },
        }}
        aria-label={t('mweb.coin.title')}
        aria-describedby="sidebar-duncit-coin-balance"
      >
        <Box
          sx={{
            width: 44,
            height: 44,
            borderRadius: '50%',
            display: 'grid',
            placeItems: 'center',
            color: gold,
            bgcolor: COIN_GOLD_TINT,
            flexShrink: 0,
          }}
        >
          <MonetizationOnIcon />
        </Box>
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography noWrap sx={{ fontSize: 15, fontWeight: 600 }}>
            {t('mweb.coin.title')}
          </Typography>
          {pending ? (
            <Skeleton width="65%" height={18} />
          ) : (
            <Typography noWrap sx={{ fontSize: 12, color: 'text.secondary' }}>
              {t('mweb.coin.sidebarCaption', { vars: { pct: earnPct } })}
            </Typography>
          )}
        </Box>
        {pending ? (
          <Skeleton width={28} height={24} />
        ) : (
          <Typography id="sidebar-duncit-coin-balance" data-testid="sidebar-duncit-coin-balance" noWrap sx={{ fontSize: 16, fontWeight: 700, color: 'secondary.main' }}>
            {balance}
          </Typography>
        )}
        <ChevronRightIcon sx={{ fontSize: 20, color: 'text.secondary' }} />
      </Stack>
    </Box>
  );
}
