import { Box, Typography } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import type { EcommBrand } from '../../queries';
import { primaryHeroBackground } from '@duncit/ui';

interface Props {
  brand: EcommBrand | null;
  onBack: () => void;
}

/** Branded header with the way back to the brand list. */
export default function BrandSettingsHero({ brand, onBack }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Box
      sx={{
        p: 2.5, borderRadius: 2, color: 'common.white',
        background: primaryHeroBackground,
      }}
    >
      <DuncitButton
        onClick={onBack}
        startIcon={<ArrowBackIcon />}
        variant="outlined"
        sx={{ color: 'inherit', borderColor: 'currentColor' }}
      >
        {t('partners.venueAvailabilityPage.back')}
      </DuncitButton>
      <Typography
        variant="h4"
        component="h1"
        sx={{
          fontWeight: 950,
          mt: 1
        }}>
        {brand?.brand_name
          ? t('partners.warehouses.pageTitle', { vars: { brand: brand.brand_name } })
          : t('partners.ecommBrandPage.brandSettings')}
      </Typography>
      <Typography variant="body2" sx={{ fontWeight: 600, mt: 0.5 }}>
        {t('partners.warehouses.pageIntro')}
      </Typography>
    </Box>
  );
}
