import { useParams } from 'react-router';
import { Stack } from '@mui/material';
import SettingsRoundedIcon from '@mui/icons-material/SettingsRounded';
import type { ProductSettingsFrameProps } from '@duncit/brand-studio';
import { DuncitButton } from '@duncit/buttons';
import PinnedBottomBar, { PINNED_BAR_ROOM } from '../../components/PinnedBottomBar';
import StudioPageHeader from '../../components/StudioPageHeader';
import { useTranslation } from '../../i18n/useTranslation';

/** A listing's settings on a phone: the Studio header, then Save pinned under
 * the form. Native twin: BrandProductSettingsScreen. */
export default function ProductSettingsFrame({ title, formId, saving, children }: Readonly<ProductSettingsFrameProps>) {
  const { t } = useTranslation();
  const { brandId = '' } = useParams<{ brandId: string }>();
  return (
    <Stack spacing={2} sx={{ width: '100%', pb: formId ? PINNED_BAR_ROOM : 0 }}>
      <StudioPageHeader icon={<SettingsRoundedIcon fontSize="small" />} title={title} backTo={`/ecomm-brand/${brandId}/products`} />
      {children}
      {formId && (
        <PinnedBottomBar testId="product-settings-bar">
          <DuncitButton type="submit" form={formId} variant="contained" size="large" fullWidth loading={saving} data-testid="product-settings-save">
            {saving ? t('partners.listProductsPage.saving') : t('partners.listProductsPage.saveSettings')}
          </DuncitButton>
        </PinnedBottomBar>
      )}
    </Stack>
  );
}
