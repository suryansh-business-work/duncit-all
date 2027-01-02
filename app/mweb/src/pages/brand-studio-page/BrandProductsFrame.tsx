import { Stack } from '@mui/material';
import Inventory2RoundedIcon from '@mui/icons-material/Inventory2Rounded';
import type { ProductListFrameProps } from '@duncit/brand-studio';
import { PINNED_BAR_ROOM } from '../../components/PinnedBottomBar';
import StudioPageHeader from '../../components/StudioPageHeader';
import { useTranslation } from '../../i18n/useTranslation';
import DeskPrimaryAction from '../brand-studio-shared/DeskPrimaryAction';

/** A brand's products on a phone: the Studio header, then Add Product pinned
 * under the list. Native twin: BrandProductsScreen. */
export default function BrandProductsFrame({ canManageProducts, onAdd, children }: Readonly<ProductListFrameProps>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={2} sx={{ width: '100%', pb: PINNED_BAR_ROOM }}>
      <StudioPageHeader icon={<Inventory2RoundedIcon fontSize="small" />} title={t('partners.listProductsPage.brandProducts')} backTo="/ecomm-brand" />
      {children}
      <DeskPrimaryAction label={t('partners.listProductsPage.addProduct')} onClick={onAdd} disabled={!canManageProducts} testId="brand-products-add" />
    </Stack>
  );
}
