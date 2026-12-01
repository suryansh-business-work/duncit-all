import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import { EM_DASH, rowMenuColumn, type DuncitColumn, type Translate } from '@duncit/table';
import { ChipList } from '@duncit/ui';
import { orDash, timeOf } from '../../security/labels';
import { labelOf } from '../shared/labels';
import { PERMISSION_KEY } from './permissions';
import type { PersonAccess } from './queries';

export interface PersonHandlers {
  onEdit: (person: PersonAccess) => void;
  onRemove: (person: PersonAccess) => void;
}

/** A person's name, or their id when nobody by that id is left. */
export const personName = (person: PersonAccess): string => person.subject_name || person.subject;

/** Everybody who was given something on top of their roles. */
export function buildPersonColumns(t: Translate, handlers: PersonHandlers): DuncitColumn<PersonAccess>[] {
  const labelsOf = (row: PersonAccess) => row.permissions.map((permission) => labelOf(PERMISSION_KEY, permission, t));
  return [
    { field: 'subject_name', headerName: t('simulatorAdmin.access.person'), width: 200, type: 'text', valueGetter: personName },
    {
      field: 'permissions',
      headerName: t('simulatorAdmin.access.permissions'),
      flex: 1,
      minWidth: 260,
      type: 'text',
      sortable: false,
      filterable: false,
      cellRenderer: (row) => <ChipList items={labelsOf(row)} empty={EM_DASH} />,
      valueGetter: (row) => labelsOf(row).join(', '),
    },
    { field: 'note', headerName: t('simulatorAdmin.common.notes'), width: 220, type: 'text', valueGetter: (row) => orDash(row.note) },
    { field: 'updated_by_name', headerName: t('simulatorAdmin.access.changedBy'), width: 180, type: 'text', valueGetter: (row) => orDash(row.updated_by_name) },
    { field: 'updated_at', headerName: t('simulatorAdmin.common.updated'), width: 190, type: 'date', valueGetter: (row) => timeOf(row.updated_at) },
    rowMenuColumn<PersonAccess>({
      headerName: t('shell.common.actions'),
      width: 90,
      ariaLabel: (row) => t('simulatorAdmin.access.rowMenu', { vars: { name: personName(row) } }),
      items: (row) => [
        { key: 'edit', label: t('shell.common.edit'), icon: <EditIcon fontSize="small" />, onClick: () => handlers.onEdit(row) },
        { key: 'remove', label: t('simulatorAdmin.access.remove'), icon: <DeleteIcon fontSize="small" />, destructive: true, onClick: () => handlers.onRemove(row) },
      ],
    }),
  ];
}
