import { Alert, Box, Chip, Skeleton, Stack, Typography } from '@mui/material';
import WarehouseRoundedIcon from '@mui/icons-material/WarehouseRounded';
import SyncRoundedIcon from '@mui/icons-material/SyncRounded';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import { Link as RouterLink } from 'react-router';
import { DeleteWarehouseDialog, usePickupActions, useWarehouseEditor } from '@duncit/brand-studio';
import { DuncitButton } from '@duncit/buttons';
import { brandPortalPath, parseApiError } from '@duncit/utils';
import { PINNED_BAR_ROOM } from '../../components/PinnedBottomBar';
import StudioPageHeader from '../../components/StudioPageHeader';
import { SURFACE_SX } from '../../theme';
import { useTranslation } from '../../i18n/useTranslation';
import DeskNotice from '../brand-studio-shared/DeskNotice';
import DeskPrimaryAction from '../brand-studio-shared/DeskPrimaryAction';
import { useBrandWarehouses } from './useBrandWarehouses';
import WarehouseCard from './WarehouseCard';
import WarehouseEditorSheet from './WarehouseEditorSheet';
import type { BrandPickupSync } from './queries';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

/** Said once a sync is back: what ShipRocket answered, and what it brought in. */
function SyncOutcome({ result }: Readonly<{ result: BrandPickupSync }>) {
  const { t } = useTranslation();
  if (result.shiprocket_error) {
    return (
      <Alert severity="error" data-testid="brand-warehouses-sync-error">
        {t('mweb.brandWarehouses.syncFailed', { vars: { error: result.shiprocket_error } })}
      </Alert>
    );
  }
  return (
    <Alert severity="success" data-testid="brand-warehouses-synced">
      {t('mweb.brandWarehouses.synced')}
      {result.adopted > 0 &&
        ` ${t('mweb.brandWarehouses.adopted', { count: result.adopted, vars: { count: result.adopted } })}`}
    </Alert>
  );
}

/**
 * Brand Studio → ShipRocket Warehouses (/products/warehouses): a brand's pickup
 * addresses with their review and ShipRocket standing, added, edited, made
 * primary, switched on or off and deleted here, and a sync that checks them
 * against ShipRocket (taking in pickups the brand's own account has). Native
 * twin: BrandWarehousesScreen.
 */
export default function BrandWarehousesPage() {
  const { t } = useTranslation();
  const desk = useBrandWarehouses();
  const actions = usePickupActions(desk.brandId, desk.reload);
  const editor = useWarehouseEditor(desk.brandId, () => {
    actions.setNotice({ severity: 'success', text: t('partners.ecommBrandPage.warehouseSaved') });
    return desk.reload();
  });
  const notice = actions.notice ? { tone: actions.notice.severity, text: actions.notice.text } : null;
  const busy = editor.saving || actions.busy;
  const failure = desk.brandsError ?? desk.error;

  let body;
  if (desk.brandsLoading || desk.loading) {
    body = <Skeleton variant="rounded" height={160} data-testid="brand-warehouses-loading" />;
  } else if (failure && desk.warehouses.length === 0) {
    body = (
      <Alert
        severity="error"
        data-testid="brand-warehouses-error"
        action={
          <DuncitButton color="inherit" size="small" onClick={desk.retry} data-testid="brand-warehouses-retry">
            {t('mweb.brandWarehouses.retry')}
          </DuncitButton>
        }
      >
        {parseApiError(failure, t('mweb.brandWarehouses.loadFailed'))}
      </Alert>
    );
  } else if (!desk.brandId) {
    body = <Alert severity="info" data-testid="brand-warehouses-no-brands">{t('mweb.brandWarehouses.noBrands')}</Alert>;
  } else if (desk.warehouses.length === 0) {
    body = <Alert severity="info" data-testid="brand-warehouses-empty">{t('mweb.brandWarehouses.empty')}</Alert>;
  } else {
    body = (
      <Stack component="ul" data-testid="brand-warehouses-list" spacing={1.5} sx={{ listStyle: 'none', m: 0, p: 0, ...RISE_CHILDREN_SX }}>
        {desk.warehouses.map((w) => (
          <Box component="li" key={w.id} sx={SURFACE_SX}>
            <WarehouseCard
              warehouse={w}
              busy={busy}
              onEdit={editor.open}
              onDelete={actions.askDelete}
              onSetDefault={actions.makeDefault}
              onToggleActive={actions.toggleActive}
            />
          </Box>
        ))}
      </Stack>
    );
  }

  return (
    <Stack
      spacing={2.5}
      sx={{ maxWidth: 760, mx: 'auto', width: '100%', pb: desk.brandId ? PINNED_BAR_ROOM : 0 }}
      data-testid="brand-warehouses-page"
    >
      <StudioPageHeader icon={<WarehouseRoundedIcon fontSize="small" />} title={t('mweb.studioOptions.brandWarehouses')} />
      {desk.brands.length > 1 && (
        <Stack direction="row" role="group" aria-label={t('mweb.brandWarehouses.brand')} data-testid="brand-warehouses-brand" sx={{ gap: 1, flexWrap: 'wrap' }}>
          {desk.brands.map((b) => (
            <Chip
              key={b.id}
              label={b.brand_name}
              color={b.id === desk.brandId ? 'primary' : 'default'}
              variant="filled"
              aria-pressed={b.id === desk.brandId}
              onClick={() => desk.selectBrand(b.id)}
              data-testid={`brand-warehouses-brand-${b.id}`}
            />
          ))}
        </Stack>
      )}
      <Alert severity="info" data-testid="brand-warehouses-review-notice">{t('partners.warehouses.reviewNotice')}</Alert>
      {desk.brandId && (
        <Stack sx={{ gap: 1 }}>
          <DuncitButton variant="text" color="inherit" size="large" sx={{ bgcolor: 'action.hover' }} fullWidth startIcon={<SyncRoundedIcon />} loading={desk.syncing} onClick={desk.sync} data-testid="brand-warehouses-sync">
            {t(desk.syncing ? 'mweb.brandWarehouses.syncing' : 'mweb.brandWarehouses.sync')}
          </DuncitButton>
          <DuncitButton variant="outlined" fullWidth startIcon={<EditRoundedIcon />} component={RouterLink} to={brandPortalPath({ id: desk.brandId }, 'settings')} data-testid="brand-warehouses-manage">
            {t('mweb.brandWarehouses.manage')}
          </DuncitButton>
        </Stack>
      )}
      {desk.outcome && <SyncOutcome result={desk.outcome} />}
      <DeskNotice notice={notice} testId="brand-warehouses-notice" />
      {body}
      {desk.brandId && <Typography variant="caption" sx={{ color: 'text.secondary' }}>{t('mweb.brandWarehouses.manageHint')}</Typography>}
      {desk.brandId && (
        <DeskPrimaryAction label={t('partners.warehouses.add')} disabled={busy} onClick={() => editor.open('new')} testId="brand-warehouses-add" />
      )}
      <WarehouseEditorSheet editor={editor} />
      <DeleteWarehouseDialog
        brandId={desk.brandId}
        target={actions.removal}
        busy={actions.removing}
        onCancel={actions.cancelRemoval}
        onConfirm={actions.confirmRemoval}
      />
    </Stack>
  );
}
