import { useParams } from 'react-router';
import { Stack } from '@mui/material';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import Inventory2RoundedIcon from '@mui/icons-material/Inventory2Rounded';
import type { ProductDetailFrameProps } from '@duncit/brand-studio';
import { DuncitRoundButton } from '@duncit/buttons';
import StudioPageHeader from '../../components/StudioPageHeader';
import { useTranslation } from '../../i18n/useTranslation';

/** One listing's details on a phone: the Studio header with Edit beside it.
 * Native twin: BrandProductDetailScreen. */
export default function ProductDetailFrame({ onEdit, children }: Readonly<ProductDetailFrameProps>) {
  const { t } = useTranslation();
  const { brandId = '' } = useParams<{ brandId: string }>();
  const edit = onEdit && (
    <DuncitRoundButton tone="surface" data-testid="product-detail-edit" aria-label={t('shell.common.edit')} onClick={onEdit}>
      <EditRoundedIcon />
    </DuncitRoundButton>
  );
  return (
    <Stack spacing={2} sx={{ width: '100%' }}>
      <StudioPageHeader
        icon={<Inventory2RoundedIcon fontSize="small" />}
        title={t('partners.listProductsPage.productDetails')}
        action={edit}
        backTo={`/ecomm-brand/${brandId}/products`}
      />
      {children}
    </Stack>
  );
}
