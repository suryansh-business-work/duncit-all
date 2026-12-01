import { Chip, Stack, Typography } from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import { DuncitIconButton } from '@duncit/buttons';
import { actionsColumn, dateColumn, EM_DASH, type DuncitColumn } from '@duncit/table';
import { modeLabel, modeOptions } from '../audiences-page/mode';
import { leadTypeLabel } from '../crm-audience-page/labels';
import MappedCell from '../found-contacts/MappedCell';
import type { AudienceListRow } from './helpers';
import { useTranslation } from '@duncit/app-settings';

type Translate = ReturnType<typeof useTranslation>['t'];

const renderList = (row: AudienceListRow) => (
  <Stack spacing={0} sx={{ lineHeight: 1.3 }}>
    <Typography variant="body2" noWrap sx={{
      fontWeight: 700
    }}>
      {row.name}
    </Typography>
    <Typography variant="caption" noWrap sx={{
      color: "text.secondary"
    }}>
      {row.description || EM_DASH}
    </Typography>
  </Stack>
);

const renderMembers = (row: AudienceListRow) => (
  <Chip
    size="small"
    color={row.member_count > 0 ? 'primary' : 'default'}
    variant="outlined"
    label={row.member_count.toLocaleString()}
  />
);

/** A saved search narrows a list as a filter does. */
const criteriaOf = (row: AudienceListRow): number => row.filters.length + (row.search ? 1 : 0);

const renderCriteria = (row: AudienceListRow) => {
  const count = criteriaOf(row);
  if (count === 0) {
    return (
      <Typography variant="body2" sx={{
        color: "text.secondary"
      }}>Everyone
              </Typography>
    );
  }
  return <Typography variant="body2">{`${count} filter${count === 1 ? '' : 's'}`}</Typography>;
};

interface ColumnDeps {
  kind: AudienceListRow['kind'];
  formatDate: (date: Date) => string;
  onDelete: (row: AudienceListRow) => void;
  onDuplicate: (row: AudienceListRow) => void;
}

/** What a list is built from: an In-App list's filters, or a CRM list's lead types. */
function criteriaColumn(kind: AudienceListRow['kind'], t: Translate): DuncitColumn<AudienceListRow> {
  if (kind === 'CRM') {
    return {
      field: 'lead_types',
      headerName: t('marketing.audiences.leadTypes'),
      type: 'text',
      sortable: false,
      filterable: false,
      minWidth: 200,
      valueGetter: (row) => row.lead_types.map((type) => leadTypeLabel(t, type)).join(', '),
    };
  }
  return {
    // The length of the stored filter array — a count with no path to order or match on.
    field: 'criteria',
    headerName: t('marketing.targetAudience.criteria'),
    type: 'number',
    sortable: false,
    filterable: false,
    width: 130,
    cellRenderer: renderCriteria,
    valueGetter: criteriaOf,
  };
}

export function getAudienceListColumns({
  kind,
  formatDate,
  onDelete,
  onDuplicate,
}: Readonly<ColumnDeps>, t: Translate): DuncitColumn<AudienceListRow>[] {
  return [
    {
      field: 'name',
      headerName: t('marketing.targetAudience.list'),
      type: 'text',
      minWidth: 260,
      flex: 1,
      cellRenderer: renderList,
      valueGetter: (row) => row.name,
    },
    {
      field: 'owner',
      headerName: t('marketing.targetAudience.owner'),
      type: 'text',
      minWidth: 160,
      valueGetter: (row) => row.owner,
    },
    {
      // Counted per list against the users collection at read time — nothing stored to order or match on.
      field: 'member_count',
      headerName: kind === 'CRM' ? t('marketing.audiences.leads') : t('marketing.common.people'),
      type: 'number',
      sortable: false,
      filterable: false,
      width: 120,
      cellRenderer: renderMembers,
      valueGetter: (row) => row.member_count,
    },
    {
      // Counted per list from what the mapping keeps of it — no path to order or match on.
      field: 'contact_map',
      headerName: t('marketing.foundContacts.listColumn'),
      type: 'number',
      sortable: false,
      filterable: false,
      minWidth: 170,
      cellRenderer: (row) => <MappedCell map={row.contact_map} />,
      valueGetter: (row) => row.contact_map?.people ?? 0,
    },
    {
      field: 'mode',
      headerName: t('marketing.audiences.updates'),
      type: 'enum',
      options: modeOptions(t),
      width: 150,
      valueGetter: (row) => modeLabel(t, row.mode),
    },
    criteriaColumn(kind, t),
    dateColumn<AudienceListRow>({
      field: 'created_at',
      headerName: t('shell.common.created'),
      hide: false,
      width: 160,
      formatDate,
    }),
    actionsColumn<AudienceListRow>({
      width: 110,
      renderExtra: (row) => (
        <DuncitIconButton
          size="small"
          aria-label={t('marketing.audiences.duplicate.action')}
          title={t('marketing.audiences.duplicate.action')}
          onClick={(event) => {
            event.stopPropagation();
            onDuplicate(row);
          }}
        >
          <ContentCopyIcon fontSize="small" />
        </DuncitIconButton>
      ),
      onDelete,
      delete: { title: t('marketing.targetAudience.deleteList'), icon: <DeleteOutlineIcon fontSize="small" /> },
    }),
  ];
}
