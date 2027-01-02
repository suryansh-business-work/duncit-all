import { Chip } from '@mui/material';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  brandName: string;
  brandId?: string | null;
  onOpen: (brandId: string) => void;
}

/** "by <brand>" under the variant chips; opens the brand when the product links
 * one. Native twin: BrandPill in ProductDetailSheet/parts. */
export default function BrandPill({ brandName, brandId, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Chip
      variant="outlined"
      data-testid="product-detail-brand"
      label={t('mweb.productDetailPage.byBrand', { vars: { brand: brandName } })}
      onClick={brandId ? () => onOpen(brandId) : undefined}
      sx={{ alignSelf: 'flex-start', height: 36, px: 0.5, fontWeight: 600 }}
    />
  );
}
