import { useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useMutation, useQuery } from '@apollo/client/react';
import { Stack } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { DuncitTable, actionsColumn, clientTableFetch, type DuncitColumn } from '@duncit/table';
import { QueryGuard } from '@duncit/ui';
import { formatDay, useTranslation } from '@duncit/app-settings';
import { fireAndForget, logs } from '@duncit/logs';
import { useHrWrite } from '../../../lib/useHrWrite';
import FormDialog from '../../employees/profile/dialogs/FormDialog';
import { HR_HOLIDAYS, REMOVE_HR_HOLIDAY, SAVE_HR_HOLIDAY, type HolidayRecord } from '../queries';
import YearPicker from '../../../components/YearPicker';
import { HolidayForm, type HolidayFormValues } from './holiday-form';

const getRowId = (row: HolidayRecord) => row.id;
const searchOf = (row: HolidayRecord) => row.name;

/** The year in the URL (`?year=`), or this one. */
function useYearParam(): [number, (year: number) => void] {
  const [params, setParams] = useSearchParams();
  const parsed = Number(params.get('year'));
  const year = Number.isInteger(parsed) && parsed > 0 ? parsed : new Date().getFullYear();
  const setYear = (next: number) => {
    const copy = new URLSearchParams(params);
    copy.set('year', String(next));
    setParams(copy, { replace: true });
  };
  return [year, setYear];
}

/** The holidays in a calendar year: add one, rename or move one, or remove it. Leave already asked for keeps its days. */
export default function HolidaysPanel() {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const write = useHrWrite();
  const [year, setYear] = useYearParam();
  const [editing, setEditing] = useState<{ holiday: HolidayRecord | null } | null>(null);
  const { data, loading, error } = useQuery(HR_HOLIDAYS, { variables: { year }, fetchPolicy: 'cache-and-network' });
  const refetch = { refetchQueries: [HR_HOLIDAYS] };
  const [save] = useMutation(SAVE_HR_HOLIDAY, refetch);
  const [remove] = useMutation(REMOVE_HR_HOLIDAY, refetch);

  const removeHoliday = async (holiday: HolidayRecord) => {
    const message = t('hrOps.leave.holiday.removeConfirm', { vars: { name: holiday.name, date: formatDay(holiday.date) } });
    if (!(await confirm({ title: t('hrOps.leave.holiday.removeTitle'), message, confirmLabel: t('hrOps.leave.holiday.remove'), destructive: true }))) return;
    await write('removeHrHoliday', async () => (await remove({ variables: { id: holiday.id } })).data?.removeHrHoliday, 'hrOps.leave.holiday.removed');
  };

  // The columns are memoised (a new set would refetch the grid), so the delete
  // button reaches this render's remover through a ref.
  const removeRef = useRef(removeHoliday);
  removeRef.current = removeHoliday;
  const columns = useMemo<DuncitColumn<HolidayRecord>[]>(
    () => [
      { field: 'date', headerName: t('hrOps.leave.holiday.date'), type: 'text', width: 180, filterable: false, valueGetter: (row) => formatDay(row.date) },
      { field: 'name', headerName: t('hrOps.leave.holiday.name'), type: 'text', flex: 1, minWidth: 200, valueGetter: (row) => row.name },
      actionsColumn<HolidayRecord>({
        onEdit: (holiday) => setEditing({ holiday }),
        onDelete: (holiday) => fireAndForget(removeRef.current(holiday), logs.portal.hr, 'HolidaysPanel', 'remove'),
        delete: { title: t('hrOps.leave.holiday.remove') },
      }),
    ],
    [t]
  );
  const rows = data?.hrHolidays;
  const fetchRows = useMemo(() => clientTableFetch([...(rows ?? [])].sort((a, b) => a.date.localeCompare(b.date)), searchOf, columns), [rows, columns]);

  const submit = async (input: HolidayFormValues) => {
    const id = editing?.holiday?.id ?? null;
    const saved = await write('saveHrHoliday', async () => (await save({ variables: { id, input } })).data?.saveHrHoliday, 'hrOps.leave.holiday.saved');
    if (saved) setEditing(null);
    return saved !== null;
  };

  return (
    <Stack spacing={2}>
      <YearPicker year={year} onChange={setYear} testId="hr-holidays-year" />
      <QueryGuard loading={loading && !data} error={data ? undefined : error} errorText={t('hrOps.common.loadFailed')}>
        <DuncitTable<HolidayRecord>
          ariaLabel={t('hrOps.leave.holiday.title', { vars: { year } })}
          tableId="hr-holidays"
          columns={columns}
          fetchRows={fetchRows}
          getRowId={getRowId}
          emptyText={t('hrOps.leave.holiday.empty', { vars: { year } })}
          searchPlaceholder={t('hrOps.leave.holiday.search')}
          toolbarActions={
            <DuncitButton variant="contained" startIcon={<AddIcon />} onClick={() => setEditing({ holiday: null })} data-testid="hr-holiday-add">
              {t('hrOps.leave.holiday.add')}
            </DuncitButton>
          }
        />
      </QueryGuard>
      <FormDialog open={!!editing} id="hr-holiday" title={editing?.holiday ? t('hrOps.leave.holiday.editTitle') : t('hrOps.leave.holiday.addTitle')} onClose={() => setEditing(null)}>
        <HolidayForm holiday={editing?.holiday ?? null} onSubmit={submit} onCancel={() => setEditing(null)} />
      </FormDialog>
    </Stack>
  );
}
