import { Box, Chip, Skeleton } from '@mui/material';
import LocationOnIcon from '@mui/icons-material/LocationOn';
import { radii } from '@duncit/auth-tokens';
import { DuncitButton } from '@duncit/buttons';
import { countryFlagUrl } from '../../utils/location-tree';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  loading: boolean;
  hasData: boolean;
  selectedLocationName?: string;
  selectedZoneName?: string;
  selectedCountryCode?: string;
  onClick: () => void;
}

export default function HeaderLocationButton({
  loading,
  hasData,
  selectedLocationName,
  selectedZoneName,
  selectedCountryCode,
  onClick,
}: Readonly<Props>) {
  const { t } = useTranslation();
  if (loading && !hasData) {
    return <Skeleton data-testid="header-location-button-loading" variant="rounded" width={90} height={28} sx={{ borderRadius: 1 }} />;
  }
  const flag = countryFlagUrl(selectedCountryCode);
  return (
    <DuncitButton
      data-testid="header-location-button"
      startIcon={
        flag ? (
          <Box component="img" src={flag} alt="" sx={{ width: 20, height: 14, borderRadius: `${radii.xs}px` }} />
        ) : (
          <LocationOnIcon />
        )
      }
      onClick={onClick}
      sx={{
        textTransform: 'none',
        color: 'text.primary',
        whiteSpace: 'nowrap',
        maxWidth: { xs: selectedZoneName ? 184 : 136, sm: 280 },
        minWidth: 0,
        overflow: 'hidden',
        minHeight: 36,
        px: 1.15,
        borderRadius: 999,
        bgcolor: 'action.hover',
        border: 1,
        borderColor: 'divider',
        fontWeight: 700,
        '& .MuiButton-startIcon': { mr: 0.5, color: 'primary.main', flex: '0 0 auto' },
        '&:hover': { bgcolor: 'action.selected' },
      }}
      size="small"
      aria-label={t('mweb.appHeader.changeCityOrZone')}
    >
      <Box component="span" sx={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>
        {selectedLocationName ?? 'Select city'}
      </Box>
      {selectedZoneName ? (
        <Chip
          data-testid="header-location-button-zone"
          size="small"
          label={selectedZoneName}
          sx={{ ml: 0.75, height: 20, maxWidth: { xs: 92, sm: 150 }, fontSize: 11, '& .MuiChip-label': { overflow: 'hidden', textOverflow: 'ellipsis' } }}
          color="primary"
        />
      ) : (
        <Box component="span" sx={{ display: 'none' }} />
      )}
    </DuncitButton>
  );
}
