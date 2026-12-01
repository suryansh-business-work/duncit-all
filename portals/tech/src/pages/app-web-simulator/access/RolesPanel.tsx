import { useCallback, useMemo, useState } from 'react';
import { Stack } from '@mui/material';
import { useConfirm } from '@duncit/dialogs';
import { DuncitTable, clientTableFetch } from '@duncit/table';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import FormDialog from '../settings/forms/FormDialog';
import { useRoles } from '../settings/forms/useRoles';
import { GrantFormBody, toGrantInput, toRoleForm, type GrantForm } from './grant';
import type { PermissionGroup } from './permissions';
import type { AccessOverview, RoleAccess } from './queries';
import { buildMatrixColumns, buildRoleColumns, matrixRows, type MatrixRow } from './roleColumns';
import type { AccessWrites } from './useAccessWrites';

const getRoleId = (row: RoleAccess) => row.role;
const getPermissionId = (row: MatrixRow) => row.permission;

interface Props {
  overview: AccessOverview;
  groups: readonly PermissionGroup[];
  writes: AccessWrites;
}

/** What each role may do: the list to change it in, and the matrix to read it from. */
export default function RolesPanel({ overview, groups, writes }: Readonly<Props>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const { nameOf } = useRoles();
  const { save, busy } = writes;
  const [editing, setEditing] = useState<RoleAccess | null>(null);

  const onDefaults = useCallback(
    async (role: RoleAccess) => {
      const ok = await confirm({
        title: t('simulatorAdmin.access.defaultsTitle'),
        message: t('simulatorAdmin.access.defaultsBody', { vars: { name: nameOf(role.role) } }),
        confirmLabel: t('simulatorAdmin.access.useDefaults'),
      });
      if (ok) await save(toGrantInput('ROLE', { ...toRoleForm(role), permissions: role.default_permissions }));
    },
    [confirm, nameOf, save, t],
  );

  const roleColumns = useMemo(() => buildRoleColumns(t, nameOf, { onEdit: setEditing, onDefaults }), [nameOf, onDefaults, t]);
  const roleRows = useMemo(() => clientTableFetch(overview.roles, (row) => `${row.role} ${nameOf(row.role)}`, roleColumns), [nameOf, overview.roles, roleColumns]);

  const matrixColumns = useMemo(() => buildMatrixColumns(t, nameOf, overview.roles), [nameOf, overview.roles, t]);
  const matrix = useMemo(
    () => clientTableFetch(matrixRows(overview.permissions, overview.human_only), (row) => row.permission, matrixColumns),
    [matrixColumns, overview.human_only, overview.permissions],
  );

  const onSubmit = async (values: GrantForm) => {
    if (await save(toGrantInput('ROLE', values))) setEditing(null);
  };

  return (
    <Stack spacing={3}>
      <SectionCard title={t('simulatorAdmin.access.rolesTitle')} subtitle={t('simulatorAdmin.access.rolesSubtitle')}>
        <DuncitTable<RoleAccess>
          ariaLabel={t('simulatorAdmin.access.rolesTitle')}
          tableId="tech-simulator-roles"
          columns={roleColumns}
          fetchRows={roleRows}
          getRowId={getRoleId}
          emptyText={t('simulatorAdmin.access.rolesEmpty')}
        />
      </SectionCard>
      <SectionCard title={t('simulatorAdmin.access.matrixTitle')} subtitle={t('simulatorAdmin.access.matrixSubtitle')}>
        <DuncitTable<MatrixRow>
          ariaLabel={t('simulatorAdmin.access.matrixTitle')}
          tableId="tech-simulator-matrix"
          columns={matrixColumns}
          fetchRows={matrix}
          getRowId={getPermissionId}
          defaultPageSize={50}
          emptyText={t('simulatorAdmin.access.rolesEmpty')}
        />
      </SectionCard>
      {editing && (
        <FormDialog title={t('simulatorAdmin.access.editRole', { vars: { name: nameOf(editing.role) } })} busy={busy} maxWidth="md" onClose={() => setEditing(null)}>
          <GrantFormBody subjectType="ROLE" initial={toRoleForm(editing)} groups={groups} busy={busy} onSubmit={onSubmit} onCancel={() => setEditing(null)} />
        </FormDialog>
      )}
    </Stack>
  );
}
