import { useMemo, type MutableRefObject } from 'react';
import EditIcon from '@mui/icons-material/Edit';
import RateReviewIcon from '@mui/icons-material/RateReview';
import { Avatar, Box, Chip, Stack, Tooltip, Typography } from '@mui/material';
import { DuncitIconButton } from '@duncit/buttons';
import { DuncitTable, dateColumn, type DuncitColumn, type TableFetch } from '@duncit/table';
import { commissionLabel } from '../../utils/commissionLabel';
import LifecycleActions from '../../components/LifecycleActions';
import { STATUS_OPTIONS, type EcommBrandRow } from './queries';
import { useTranslation } from '@duncit/app-settings';

interface Props {
  fetchRows: TableFetch<EcommBrandRow>;
  refetchRef: MutableRefObject<(() => void) | null>;
  onEdit: (brand: EcommBrandRow) => void;
  onReview: (brand: EcommBrandRow) => void;
  canHardDelete: boolean;
  onToggleActive: (brand: EcommBrandRow) => void;
  onDelete: (brand: EcommBrandRow) => void;
}

const getBrandRowId = (b: EcommBrandRow) => b.id;

const renderBrand = (b: EcommBrandRow) => (
  <Stack direction="row" spacing={1} sx={{
    alignItems: "center"
  }}>
    <Avatar src={b.logo_url || undefined} alt="" variant="rounded" sx={{ width: 32, height: 32 }}>
      {(b.brand_name || '?').charAt(0).toUpperCase()}
    </Avatar>
    <Box>
      <Typography variant="body2" sx={{
        fontWeight: 700
      }}>{b.brand_name || 'Untitled brand'}</Typography>
      <Typography variant="caption" sx={{
        color: "text.secondary"
      }}>{b.tagline || '—'}</Typography>
    </Box>
  </Stack>
);

const categoriesValue = (b: EcommBrandRow) => (b.product_categories ?? []).join(', ') || '—';

const renderProducts = (b: EcommBrandRow) => (
  <Chip size="small" variant="outlined" label={`${b.approved_product_count ?? 0} live`} />
);

const renderOwner = (b: EcommBrandRow) => (
  <>
    <Typography variant="body2">{b.contact_person || '—'}</Typography>
    <Typography
      variant="caption"
      sx={{
        color: "text.secondary",
        display: "block"
      }}>{b.contact_email || b.contact_phone || '—'}</Typography>
  </>
);

const renderStatus = (b: EcommBrandRow) => <Chip size="small" label={b.status} />;

// Active only reflects a live, Approved brand — Draft/Submitted/Rejected all
// read as Inactive regardless of the is_active flag.
const isActiveBrand = (b: EcommBrandRow) => b.status === 'APPROVED' && b.is_active !== false;
const activeValue = (b: EcommBrandRow) => (isActiveBrand(b) ? 'Active' : 'Inactive');

const renderActive = (b: EcommBrandRow) => (
  <Chip size="small" variant="outlined" color={isActiveBrand(b) ? 'success' : 'default'} label={activeValue(b)} />
);

const renderCommission = (b: EcommBrandRow) => (
  <Chip size="small" variant="outlined" label={commissionLabel(b.product_commission_override)} />
);

export default function EcommBrandsTable({
  fetchRows,
  refetchRef,
  onEdit,
  onReview,
  canHardDelete,
  onToggleActive,
  onDelete,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const columns = useMemo<DuncitColumn<EcommBrandRow>[]>(() => {
    const renderActions = (b: EcommBrandRow) => (
      <>
        <Tooltip title={t('shell.common.edit')}>
          <DuncitIconButton size="small" onClick={() => onEdit(b)}>
            <EditIcon fontSize="small" />
          </DuncitIconButton>
        </Tooltip>
        <Tooltip title={t('onboarding.common.review')}>
          <DuncitIconButton size="small" onClick={() => onReview(b)} data-testid={`brand-review-${b.id}`}>
            <RateReviewIcon fontSize="small" />
          </DuncitIconButton>
        </Tooltip>
        <LifecycleActions
          active={b.is_active !== false}
          onToggleActive={() => onToggleActive(b)}
          canHardDelete={canHardDelete}
          onDelete={() => onDelete(b)}
        />
      </>
    );
    return [
      {
        field: 'brand_no',
        headerName: t('onboarding.ecommBrands.brandId'),
        width: 130,
        type: 'text',
        valueGetter: (b) => b.brand_no || '—',
      },
      {
        field: 'brand_name',
        headerName: t('onboarding.ecommBrands.brand'),
        flex: 1,
        minWidth: 200,
        type: 'text',
        cellRenderer: renderBrand,
        valueGetter: (b) => b.brand_name || 'Untitled brand',
      },
      {
        field: 'product_categories',
        headerName: t('shell.nav.categories'),
        type: 'text',
        minWidth: 160,
        valueGetter: categoriesValue,
      },
      {
        field: 'approved_product_count',
        headerName: t('onboarding.ecommBrands.products'),
        type: 'number',
        // A count of the products collection resolved per row — the brand document holds no path to order or match.
        sortable: false,
        filterable: false,
        width: 110,
        cellRenderer: renderProducts,
        valueGetter: (b) => b.approved_product_count ?? 0,
      },
      {
        field: 'contact_person',
        headerName: t('onboarding.common.owner'),
        minWidth: 160,
        type: 'text',
        cellRenderer: renderOwner,
        valueGetter: (b) => b.contact_person || '—',
      },
      { field: 'city', headerName: t('onboarding.common.city'), hide: true, minWidth: 130, type: 'text' },
      {
        field: 'status',
        headerName: t('shell.common.status'),
        width: 125,
        type: 'enum',
        options: STATUS_OPTIONS,
        cellRenderer: renderStatus,
        valueGetter: (b) => b.status,
      },
      {
        field: 'is_active',
        headerName: t('onboarding.common.active'),
        width: 110,
        type: 'boolean',
        cellRenderer: renderActive,
        valueGetter: activeValue,
      },
      {
        field: 'product_commission_pct',
        headerName: t('onboarding.common.commission'),
        width: 130,
        type: 'number',
        cellRenderer: renderCommission,
        valueGetter: (b) => commissionLabel(b.product_commission_override),
      },
      dateColumn<EcommBrandRow>({ field: 'submitted_at', headerName: t('onboarding.common.submitted'), hide: false, width: 125 }),
      { field: 'created_at', headerName: t('shell.common.created'), hide: true, width: 125, type: 'date' },
      { field: 'actions', headerName: t('shell.common.actions'), type: 'actions', width: 160, cellRenderer: renderActions },
    ];
  }, [onEdit, onReview, canHardDelete, onToggleActive, onDelete]);

  return (
    <DuncitTable<EcommBrandRow>
      tableId="onboarding-ecomm-brands"
      ariaLabel={t('shell.nav.brands')}
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getBrandRowId}
      emptyText={t('onboarding.ecommBrands.noBrandsFound')}
      defaultSort={{ field: 'created_at', dir: 'desc' }}
      searchPlaceholder="Search brand, contact or city"
      refetchRef={refetchRef}
    />
  );
}
