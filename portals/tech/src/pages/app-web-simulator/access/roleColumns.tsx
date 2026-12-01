import { Chip, Stack } from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import EditIcon from '@mui/icons-material/Edit';
import RestoreIcon from '@mui/icons-material/Restore';
import { rowMenuColumn, type DuncitColumn, type Translate } from '@duncit/table';
import { GROUP_KEY, PERMISSION_KEY, differs, groupOf } from './permissions';
import { labelOf, optionsOf } from '../shared/labels';
import type { RoleAccess } from './queries';

type NameOf = (role: string) => string;

export interface RoleHandlers {
  onEdit: (role: RoleAccess) => void;
  onDefaults: (role: RoleAccess) => void;
}

const isChanged = (row: RoleAccess): boolean => differs(row.permissions, row.default_permissions);

/** The roles, how much each may do, and whether somebody changed it. */
export function buildRoleColumns(t: Translate, nameOf: NameOf, handlers: RoleHandlers): DuncitColumn<RoleAccess>[] {
  const stateOf = (row: RoleAccess): string => {
    if (row.locked) return t('simulatorAdmin.access.locked');
    return isChanged(row) ? t('simulatorAdmin.access.changed') : t('simulatorAdmin.access.standard');
  };
  return [
    { field: 'role', headerName: t('simulatorAdmin.access.role'), flex: 1, minWidth: 200, type: 'text', valueGetter: (row) => nameOf(row.role) },
    {
      field: 'permissions',
      headerName: t('simulatorAdmin.access.permissions'),
      width: 150,
      type: 'number',
      sortable: false,
      filterable: false,
      valueGetter: (row) => row.permissions.length,
    },
    {
      field: 'customized',
      headerName: t('shell.common.status'),
      width: 190,
      type: 'text',
      sortable: false,
      filterable: false,
      cellRenderer: (row) => <Chip size="small" variant="outlined" color={!row.locked && isChanged(row) ? 'warning' : 'default'} label={stateOf(row)} />,
      valueGetter: stateOf,
    },
    rowMenuColumn<RoleAccess>({
      headerName: t('shell.common.actions'),
      width: 90,
      ariaLabel: (row) => t('simulatorAdmin.access.rowMenu', { vars: { name: nameOf(row.role) } }),
      items: (row) =>
        row.locked
          ? []
          : [
              { key: 'edit', label: t('shell.common.edit'), icon: <EditIcon fontSize="small" />, onClick: () => handlers.onEdit(row) },
              {
                key: 'defaults',
                label: t('simulatorAdmin.access.useDefaults'),
                icon: <RestoreIcon fontSize="small" />,
                disabled: !isChanged(row),
                onClick: () => handlers.onDefaults(row),
              },
            ],
    }),
  ];
}

/** One row of the matrix: a permission, and what every role holds of it. */
export interface MatrixRow {
  permission: string;
  group: string;
  human_only: boolean;
}

/** A role's cell: whether it holds the permission, and whether that is not its default. */
function cellOf(role: RoleAccess, permission: string, t: Translate) {
  const held = role.permissions.includes(permission);
  const changed = held !== role.default_permissions.includes(permission);
  const word = held ? t('shell.common.yes') : t('shell.common.no');
  return { held, changed, text: changed ? t('simulatorAdmin.access.cellChanged', { vars: { value: word } }) : word };
}

function renderCell(role: RoleAccess, permission: string, t: Translate) {
  const { held, changed, text } = cellOf(role, permission, t);
  return (
    <Stack direction="row" spacing={0.5} role="img" aria-label={text} title={text} sx={{ alignItems: 'center', color: changed ? 'warning.main' : 'text.primary' }}>
      {held && <CheckIcon fontSize="small" />}
      {changed && <Chip size="small" variant="outlined" color="warning" label={t('simulatorAdmin.access.changed')} />}
    </Stack>
  );
}

/** The matrix's columns: the permission, its group, then one column a role. */
export function buildMatrixColumns(t: Translate, nameOf: NameOf, roles: readonly RoleAccess[]): DuncitColumn<MatrixRow>[] {
  return [
    {
      field: 'permission',
      headerName: t('simulatorAdmin.access.permission'),
      flex: 1,
      minWidth: 260,
      type: 'text',
      sortable: false,
      filterable: false,
      cellRenderer: (row) => (
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <span>{labelOf(PERMISSION_KEY, row.permission, t)}</span>
          {row.human_only && <Chip size="small" variant="outlined" label={t('simulatorAdmin.access.peopleOnly')} />}
        </Stack>
      ),
      valueGetter: (row) => labelOf(PERMISSION_KEY, row.permission, t),
    },
    { field: 'group', headerName: t('simulatorAdmin.access.groupCol'), width: 160, type: 'enum', options: optionsOf(GROUP_KEY, t), valueGetter: (row) => labelOf(GROUP_KEY, row.group, t) },
    ...roles.map(
      (role): DuncitColumn<MatrixRow> => ({
        field: `role_${role.role}`,
        headerName: nameOf(role.role),
        width: 170,
        type: 'text',
        sortable: false,
        filterable: false,
        cellRenderer: (row) => renderCell(role, row.permission, t),
        valueGetter: (row) => cellOf(role, row.permission, t).text,
      }),
    ),
  ];
}

export const matrixRows = (permissions: readonly string[], humanOnly: readonly string[]): MatrixRow[] =>
  permissions.map((permission) => ({ permission, group: groupOf(permission), human_only: humanOnly.includes(permission) }));
