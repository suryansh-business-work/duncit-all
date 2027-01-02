import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Box, Stack, Typography } from '@mui/material';
import SellRoundedIcon from '@mui/icons-material/SellRounded';
import StorefrontRoundedIcon from '@mui/icons-material/StorefrontRounded';
import { parseApiError } from '@duncit/utils';
import { PINNED_BAR_ROOM } from '../../components/PinnedBottomBar';
import StudioPageHeader from '../../components/StudioPageHeader';
import { SURFACE_SX } from '../../theme';
import { useTranslation } from '../../i18n/useTranslation';
import DeskBody from '../brand-studio-shared/DeskBody';
import DeskNotice from '../brand-studio-shared/DeskNotice';
import DeskPager from '../brand-studio-shared/DeskPager';
import DeskPrimaryAction from '../brand-studio-shared/DeskPrimaryAction';
import DeskSearch from '../brand-studio-shared/DeskSearch';
import { brandActionItems, brandPortalPath, pendingChange, type BrandActionKey, type PendingBrandChange } from './brand-actions';
import BrandActionsMenu from './BrandActionsMenu';
import BrandConfirmDialog from './BrandConfirmDialog';
import BrandRow from './BrandRow';
import DeletionRequestDialog from './deletion-request/DeletionRequestDialog';
import type { BrandDeletionTarget } from './deletion-request/useCatalogDeletionRequest';
import type { BrandListRow } from './queries';
import { useBrandList } from './useBrandList';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

/**
 * Brand Studio → Your Brands (/products/brands): the partner's brands with
 * their review, live and integration standing, and the row menu — details,
 * pause / resume, delete, the deletion request a live brand needs and its
 * withdrawal. Setting a brand up, its products and its settings open their own
 * pages (brand-studio-page). Native twin: BrandListScreen.
 */
export default function BrandListPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const desk = useBrandList();
  const [menuFor, setMenuFor] = useState<BrandListRow | null>(null);
  const [pending, setPending] = useState<PendingBrandChange | null>(null);
  const [deletion, setDeletion] = useState<BrandDeletionTarget | null>(null);
  const openDetails = (brand: BrandListRow) => navigate(`/products/brands/${brand.id}`);

  const pick = (brand: BrandListRow, key: BrandActionKey) => {
    setMenuFor(null);
    desk.clearNotice();
    if (key === 'view') openDetails(brand);
    else if (key === 'delete' && brand.status === 'APPROVED') setDeletion({ id: brand.id, name: desk.nameOf(brand) });
    else if (key === 'pause' || key === 'delete' || key === 'withdraw-deletion') setPending(pendingChange(key, brand, desk.deletionFor(brand.id)));
    else navigate(brandPortalPath(brand, key));
  };

  const confirm = (change: PendingBrandChange) => {
    if (change.kind === 'withdraw') return desk.withdrawDeletion(change.brand, change.request);
    return change.kind === 'pause' ? desk.togglePause(change.brand) : desk.deleteBrand(change.brand);
  };

  return (
    <Stack spacing={2.5} sx={{ maxWidth: 760, mx: 'auto', width: '100%', pb: PINNED_BAR_ROOM }} data-testid="brand-list-page">
      <StudioPageHeader icon={<StorefrontRoundedIcon fontSize="small" />} title={t('mweb.studioOptions.yourBrands')} />
      <DeskSearch value={desk.search} onChange={desk.setSearch} label={t('partners.ecommBrandPage.searchPlaceholder')} testId="brand-list-search" />
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>{t('partners.ecommBrandPage.heroIntro')}</Typography>
      <DeskNotice notice={desk.notice} testId="brand-list-notice" />
      <DeskBody
        loading={desk.loading}
        error={desk.error ? parseApiError(desk.error, t('mweb.brandOrders.loadFailed')) : null}
        empty={desk.rows.length === 0}
        emptyTitle={t('partners.ecommBrandPage.noBrandsYetCreateYourFirst')}
        emptyIcon={<SellRoundedIcon />}
        onRetry={desk.retry}
        testId="brand-list"
      >
        <Stack component="ul" data-testid="brand-list-rows" spacing={1.5} sx={{ listStyle: 'none', m: 0, p: 0, ...RISE_CHILDREN_SX }}>
          {desk.rows.map((brand) => (
            <Box component="li" key={brand.id} sx={{ ...SURFACE_SX, overflow: 'hidden' }}>
              <BrandRow
                brand={brand}
                request={desk.deletionFor(brand.id)}
                onOpen={() => openDetails(brand)}
                onMenu={() => setMenuFor(brand)}
              />
            </Box>
          ))}
        </Stack>
        <DeskPager page={desk.page} pages={desk.pages} onPage={desk.setPage} testId="brand-list-pager" />
      </DeskBody>
      <DeskPrimaryAction label={t('partners.ecommBrandPage.newBrand')} onClick={() => navigate('/ecomm-brand/new')} testId="brands-new-brand" />
      {menuFor && (
        <BrandActionsMenu
          title={desk.nameOf(menuFor)}
          items={brandActionItems(menuFor, desk.deletionFor(menuFor.id))}
          onPick={(key) => pick(menuFor, key)}
          onClose={() => setMenuFor(null)}
        />
      )}
      {pending && (
        <BrandConfirmDialog
          pending={pending}
          busy={desk.busy}
          name={desk.nameOf(pending.brand)}
          onConfirm={() => confirm(pending)}
          onClose={() => setPending(null)}
        />
      )}
      {deletion && <DeletionRequestDialog target={deletion} onClose={() => setDeletion(null)} onDone={desk.deletionChanged} />}
    </Stack>
  );
}
