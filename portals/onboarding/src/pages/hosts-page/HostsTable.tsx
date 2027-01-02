import { useMemo, type MutableRefObject } from 'react';
import EditIcon from '@mui/icons-material/Edit';
import RateReviewIcon from '@mui/icons-material/RateReview';
import VisibilityIcon from '@mui/icons-material/Visibility';
import { Link as RouterLink } from 'react-router';
import { Chip, Link, Tooltip, Typography } from '@mui/material';
import { DuncitIconButton } from '@duncit/buttons';
import { DuncitTable, dateColumn, type DuncitColumn, type TableFetch } from '@duncit/table';
import { nationalPhoneDigits } from '@duncit/utils';
import { categoryPath } from '../../utils/categoryPath';
import { commissionLabel } from '../../utils/commissionLabel';
import LifecycleActions from '../../components/LifecycleActions';
import { STATUS_OPTIONS, type HostCategoryRow, type HostRow } from './queries';
import { useTranslation } from '@duncit/app-settings';

interface Props {
  fetchRows: TableFetch<HostRow>;
  refetchRef: MutableRefObject<(() => void) | null>;
  onEdit: (host: HostRow) => void;
  onReview: (host: HostRow) => void;
  canHardDelete: boolean;
  onToggleActive: (host: HostRow) => void;
  onDelete: (host: HostRow) => void;
}

const getHostRowId = (h: HostRow) => h.id;

function CategoryCell({ categories }: Readonly<{ categories?: HostCategoryRow[] | null }>) {
  if (!categories || categories.length === 0) {
    return (
      <Typography variant="body2" sx={{
        color: "text.secondary"
      }}>—</Typography>
    );
  }
  return (
    <>
      {categories.map((c) => (
        <Typography key={c.sub_category_id} variant="body2" sx={{
          display: "block"
        }}>
          {categoryPath(c) || '—'}
        </Typography>
      ))}
    </>
  );
}

const renderHost = (h: HostRow) => (
  <>
    <Link
      component={RouterLink}
      to={`/hosts/${h.id}`}
      underline="hover"
      variant="body2"
      color="inherit"
      sx={{
        fontWeight: 700
      }}
    >
      {h.full_name || '—'}
    </Link>
    <Typography
      variant="caption"
      sx={{
        color: "text.secondary",
        display: "block"
      }}>{h.user_id}</Typography>
  </>
);

const renderContact = (h: HostRow) => (
  <>
    <Typography variant="body2">{h.email || '—'}</Typography>
    <Typography
      variant="caption"
      sx={{
        color: "text.secondary",
        display: "block"
      }}>
      {nationalPhoneDigits(h.phone) || '—'}
    </Typography>
  </>
);

const documentsValue = (h: HostRow) =>
  `PAN: ${h.pan_number || '—'} · Aadhar: ${h.aadhar_number || '—'}`;

const renderDocuments = (h: HostRow) => (
  <>
    <Typography variant="caption" sx={{
      display: "block"
    }}>PAN: {h.pan_number || '—'}</Typography>
    <Typography variant="caption" sx={{
      display: "block"
    }}>Aadhar: {h.aadhar_number || '—'}</Typography>
  </>
);

const renderCategories = (h: HostRow) => <CategoryCell categories={h.host_categories} />;

const categoriesValue = (h: HostRow) =>
  (h.host_categories ?? []).map((c) => categoryPath(c) || '—').join(' | ');

const renderStatus = (h: HostRow) => <Chip size="small" label={h.status} />;

// Active only reflects a live, Approved host — Draft/Submitted/Rejected all
// read as Inactive regardless of the is_active flag.
const isActiveHost = (h: HostRow) => h.status === 'APPROVED' && h.is_active !== false;
const activeValue = (h: HostRow) => (isActiveHost(h) ? 'Active' : 'Inactive');

const renderActive = (h: HostRow) => (
  <Chip size="small" variant="outlined" color={isActiveHost(h) ? 'success' : 'default'} label={activeValue(h)} />
);

const renderOwnCommission = (h: HostRow) => (
  <Chip size="small" variant="outlined" label={commissionLabel(h.own_venue_commission_override)} />
);
const renderCommission = (h: HostRow) => (
  <Chip size="small" variant="outlined" label={commissionLabel(h.host_commission_override)} />
);

export default function HostsTable({
  fetchRows,
  refetchRef,
  onEdit,
  onReview,
  canHardDelete,
  onToggleActive,
  onDelete,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const columns = useMemo<DuncitColumn<HostRow>[]>(() => {
    const renderActions = (h: HostRow) => (
      <>
        <Tooltip title={t('onboarding.hosts.hostDetails')}>
          <DuncitIconButton size="small" component={RouterLink} to={`/hosts/${h.id}`} data-testid={`host-view-${h.id}`}>
            <VisibilityIcon fontSize="small" />
          </DuncitIconButton>
        </Tooltip>
        <Tooltip title={t('shell.common.edit')}>
          <DuncitIconButton size="small" onClick={() => onEdit(h)}>
            <EditIcon fontSize="small" />
          </DuncitIconButton>
        </Tooltip>
        <Tooltip title={t('onboarding.common.review')}>
          <DuncitIconButton size="small" onClick={() => onReview(h)} data-testid={`host-review-${h.id}`}>
            <RateReviewIcon fontSize="small" />
          </DuncitIconButton>
        </Tooltip>
        <LifecycleActions
          active={h.is_active !== false}
          onToggleActive={() => onToggleActive(h)}
          canHardDelete={canHardDelete}
          onDelete={() => onDelete(h)}
        />
      </>
    );
    return [
      { field: 'host_no', headerName: t('onboarding.hosts.hostId'), width: 130, type: 'text', valueGetter: (h) => h.host_no || '—' },
      { field: 'full_name', headerName: t('onboarding.common.host'), flex: 1, minWidth: 170, type: 'text', cellRenderer: renderHost, valueGetter: (h) => h.full_name || '—' },
      { field: 'email', headerName: t('onboarding.common.contact'), minWidth: 180, type: 'text', cellRenderer: renderContact, valueGetter: (h) => h.email || '—' },
      // Two identity numbers (PAN + Aadhaar) shown as one cell — no single path, and not a value to search by.
      { field: 'documents', headerName: t('shell.nav.documents'), type: 'text', sortable: false, filterable: false, minWidth: 170, cellRenderer: renderDocuments, valueGetter: documentsValue },
      { field: 'host_categories', headerName: t('onboarding.common.category'), type: 'text', minWidth: 200, cellRenderer: renderCategories, valueGetter: categoriesValue },
      { field: 'status', headerName: t('shell.common.status'), width: 125, type: 'enum', options: STATUS_OPTIONS, cellRenderer: renderStatus, valueGetter: (h) => h.status },
      { field: 'is_active', headerName: t('onboarding.common.active'), width: 110, type: 'boolean', cellRenderer: renderActive, valueGetter: activeValue },
      // Read from the host's user account per page — the host document holds no path to order or match.
      { field: 'commission', headerName: t('onboarding.common.commission'), type: 'number', sortable: false, filterable: false, width: 130, cellRenderer: renderCommission, valueGetter: (h) => commissionLabel(h.host_commission_override) },
      { field: 'own_venue_commission', headerName: t('onboarding.hosts.colOwnVenueCommission'), type: 'number', sortable: false, filterable: false, width: 150, cellRenderer: renderOwnCommission, valueGetter: (h) => commissionLabel(h.own_venue_commission_override) },
      dateColumn<HostRow>({ field: 'submitted_at', headerName: t('onboarding.common.submitted'), hide: false, width: 125 }),
      { field: 'created_at', headerName: t('shell.common.created'), hide: true, width: 125, type: 'date' },
      { field: 'actions', headerName: t('shell.common.actions'), type: 'actions', width: 190, cellRenderer: renderActions },
    ];
  }, [onEdit, onReview, canHardDelete, onToggleActive, onDelete]);

  return (
    <DuncitTable<HostRow>
      tableId="onboarding-hosts"
      ariaLabel={t('onboarding.common.hosts')}
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getHostRowId}
      emptyText={t('onboarding.hosts.noHostsFound')}
      defaultSort={{ field: 'created_at', dir: 'desc' }}
      searchPlaceholder="Search name, email or phone"
      refetchRef={refetchRef}
    />
  );
}
