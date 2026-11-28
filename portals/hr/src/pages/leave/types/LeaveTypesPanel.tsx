import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { DuncitTable, clientTableFetch } from '@duncit/table';
import { QueryGuard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { useHrWrite } from '../../../lib/useHrWrite';
import FormDialog from '../../employees/profile/dialogs/FormDialog';
import { HR_LEAVE_TYPES, SAVE_HR_LEAVE_TYPE, type LeaveTypeRecord } from '../queries';
import { LeaveTypeForm, type LeaveTypeFormValues } from './leave-type-form';
import { getTypeColumns } from './type-columns';

const getRowId = (row: LeaveTypeRecord) => row.id;
const searchOf = (row: LeaveTypeRecord) => `${row.name} ${row.code}`;

/** The kinds of leave HR offers, switched-off ones too; add one or change one in a dialog. */
export default function LeaveTypesPanel() {
  const { t } = useTranslation();
  const write = useHrWrite();
  const [editing, setEditing] = useState<{ type: LeaveTypeRecord | null } | null>(null);
  const { data, loading, error } = useQuery(HR_LEAVE_TYPES, { variables: { include_inactive: true }, fetchPolicy: 'cache-and-network' });
  const [save] = useMutation(SAVE_HR_LEAVE_TYPE, { refetchQueries: [HR_LEAVE_TYPES] });
  const columns = useMemo(() => getTypeColumns(t, (type) => setEditing({ type })), [t]);
  const rows = data?.hrLeaveTypes;
  const fetchRows = useMemo(() => clientTableFetch(rows ?? [], searchOf, columns), [rows, columns]);

  const submit = async (input: LeaveTypeFormValues) => {
    const id = editing?.type?.id ?? null;
    const saved = await write('saveHrLeaveType', async () => (await save({ variables: { id, input } })).data?.saveHrLeaveType, 'hrOps.leave.type.saved');
    if (saved) setEditing(null);
    return saved !== null;
  };

  return (
    <QueryGuard loading={loading && !data} error={data ? undefined : error} errorText={t('hrOps.common.loadFailed')}>
      <DuncitTable<LeaveTypeRecord>
        ariaLabel={t('hrOps.leave.typesTitle')}
        tableId="hr-leave-types"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        emptyText={t('hrOps.leave.typesEmpty')}
        searchPlaceholder={t('hrOps.leave.typesSearch')}
        toolbarActions={
          <DuncitButton variant="contained" startIcon={<AddIcon />} onClick={() => setEditing({ type: null })} data-testid="hr-leave-type-add">
            {t('hrOps.leave.type.add')}
          </DuncitButton>
        }
      />
      <FormDialog
        open={!!editing}
        id="hr-leave-type"
        title={editing?.type ? t('hrOps.leave.type.editTitle', { vars: { name: editing.type.name } }) : t('hrOps.leave.type.addTitle')}
        onClose={() => setEditing(null)}
      >
        <LeaveTypeForm leaveType={editing?.type ?? null} onSubmit={submit} onCancel={() => setEditing(null)} />
      </FormDialog>
    </QueryGuard>
  );
}
