import { Box, Skeleton, Typography } from '@mui/material';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import LocationOnIcon from '@mui/icons-material/LocationOn';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  selectedLocationName?: string;
  selectedZoneName?: string;
  loading: boolean;
  hasData: boolean;
  onOpen: () => void;
  /** Home: no pill behind it, one size up. */
  flat?: boolean;
}

/** The location pill — coral pin + "City · Zone" + chevron — that opens the
 * location picker. Every studio mode renders it — a host, venue owner or club
 * admin browses the same city list a user does, so the switcher is never
 * hidden behind a role. Native twin: components/AppHeader/HeaderLocationRow. */
export default function HeaderLocationRow({
  selectedLocationName,
  selectedZoneName,
  loading,
  hasData,
  onOpen,
  flat = false,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const cityText = selectedZoneName
    ? `${selectedLocationName ?? 'Select city'} · ${selectedZoneName}`
    : (selectedLocationName ?? 'Select city');

  return (
    <Box
      data-testid="header-location"
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onOpen();
        }
      }}
      aria-label={t('mweb.appHeader.changeCityOrZone')}
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.75,
        flex: '0 1 auto',
        height: 40,
        minHeight: 40,
        minWidth: 0,
        maxWidth: '100%',
        px: flat ? 0 : 1.5,
        // The pin glyph has air inside its box: pull it back so its ink sits on the gutter.
        ml: flat ? -0.5 : 0,
        boxSizing: 'border-box',
        borderRadius: 999,
        cursor: 'pointer',
        bgcolor: flat ? 'transparent' : 'background.paper',
        border: flat ? 0 : '1px solid var(--duncit-card-border)',
      }}
    >
      {loading && !hasData ? (
        <Skeleton variant="text" width={110} height={16} />
      ) : (
        <>
          <LocationOnIcon sx={{ fontSize: flat ? 22 : 18, color: 'secondary.main', flex: '0 0 auto' }} />
          <Typography
            noWrap
            sx={{ fontSize: flat ? 16 : 13, fontWeight: 600, color: 'text.primary', minWidth: 0 }}
          >
            {cityText}
          </Typography>
          <KeyboardArrowDownIcon sx={{ fontSize: flat ? 22 : 18, color: 'text.secondary', flex: '0 0 auto' }} />
        </>
      )}
    </Box>
  );
}
