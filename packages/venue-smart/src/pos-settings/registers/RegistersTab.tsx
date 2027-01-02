import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Chip, Stack } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { DuncitTable, actionsColumn, clientTableFetch, type DuncitColumn } from '@duncit/table';
import { PinnedAction } from '@duncit/ui/pinned-action';
import { useIsPhone } from '../../common/phone';
import { PhoneCard } from '../phone/phoneParts';
import { registersOnPhone } from '../phone/phoneRows';
import { POS_REGISTERS } from '../../pos/pos.documents';
import type { PosRegister } from '../../pos/pos.types';
import { useVenueSmartCopy } from '../../pos/shared/copy';
import LoadState from '../../pos/shared/LoadState';
import { useReread } from '../../common/host';
import { asShown } from '../../pos/shared/columns';
import PosDialog from '../../pos/shared/PosDialog';
import { RegisterForm, toRegisterSettings, type RegisterValues } from '../forms/register';
import { SAVE_REGISTER } from '../settings.documents';
import { useSettingsWrite } from '../useSettingsWrite';

/** undefined: no dialog; null: adding a register. */
type Editing = PosRegister | null | undefined;

const getRowId = (row: PosRegister) => row.id;
const KEY = 'venueSmartWebPos.settings.registers';

/** The tills at the venue's counter: name, place, whether discounts/voids/refunds need a manager's PIN, and whether the till is open now. */
export default function RegistersTab({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useVenueSmartCopy();
  const reread = useReread();
  const isPhone = useIsPhone();
  const [editing, setEditing] = useState<Editing>(undefined);
  const { data, error, refetch } = useQuery(POS_REGISTERS, { variables: { venue_id: venueId }, fetchPolicy: 'cache-and-network' });
  const [saveRegister] = useMutation(SAVE_REGISTER, { refetchQueries: ['WebPosRegisters'] });
  const write = useSettingsWrite();
  const rows = useMemo(() => data?.venueRegisters ?? [], [data]);

  const allColumns = useMemo<DuncitColumn<PosRegister>[]>(
    () => [
      { field: 'name', headerName: t(`${KEY}.colName`), width: 180, type: 'text', valueGetter: (row) => row.name },
      { field: 'location', headerName: t(`${KEY}.colLocation`), width: 160, type: 'text', valueGetter: (row) => row.location },
      {
        field: 'manager_approval',
        headerName: t(`${KEY}.colApproval`),
        width: 160,
        type: 'text',
        ...asShown<PosRegister>((row) => t(row.settings.manager_approval ? `${KEY}.on` : `${KEY}.off`)),
      },
      {
        field: 'till',
        headerName: t(`${KEY}.colTill`),
        width: 120,
        type: 'text',
        ...asShown<PosRegister>((row) => t(row.open_shift_id ? `${KEY}.open` : `${KEY}.closed`)),
        cellRenderer: (row) => <Chip size="small" color={row.open_shift_id ? 'success' : 'default'} label={t(row.open_shift_id ? `${KEY}.open` : `${KEY}.closed`)} />,
      },
      actionsColumn<PosRegister>({ width: 90, onEdit: setEditing, edit: { ariaLabel: (row) => t(`${KEY}.edit`, { vars: { name: row.name } }) } }),
    ],
    [t],
  );
  const columns = useMemo(() => (isPhone ? registersOnPhone(allColumns, t) : allColumns), [allColumns, isPhone, t]);
  const fetchRows = useMemo(() => clientTableFetch(rows, (row) => `${row.name} ${row.location}`, columns), [rows, columns]);

  const close = () => setEditing(undefined);
  const onSave = async (register: PosRegister | null, values: RegisterValues) => {
    const input = {
      ...(register ? { register_id: register.id, active: values.active } : {}),
      name: values.name,
      location: values.location,
      settings: toRegisterSettings(values),
    };
    if (await write(() => saveRegister({ variables: { venue_id: venueId, input } }), t(`${KEY}.saved`))) close();
  };

  return (
    <Stack spacing={1.5} data-testid="settings-registers">
      <PinnedAction testId="register-add-bar">
        <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
          <DuncitButton variant="contained" startIcon={<AddIcon />} onClick={() => setEditing(null)} data-testid="register-add">
            {t(`${KEY}.add`)}
          </DuncitButton>
        </Stack>
      </PinnedAction>
      <LoadState loading={!data} error={data ? null : error} onRetry={reread(refetch, 'pos.settings.registers')} testId="settings-registers">
        <PhoneCard>
          <DuncitTable
            tableId="venue-smart-pos-registers"
            columns={columns}
            fetchRows={fetchRows}
            getRowId={getRowId}
            onRowClick={isPhone ? setEditing : undefined}
            emptyText={t(`${KEY}.empty`)}
            ariaLabel={t('venueSmartWebPos.settings.registersTab')}
          />
        </PhoneCard>
      </LoadState>
      <PosDialog
        open={editing !== undefined}
        title={editing ? t(`${KEY}.editTitle`, { vars: { name: editing.name } }) : t(`${KEY}.addTitle`)}
        onClose={close}
        testId="register-dialog"
      >
        {editing === undefined ? null : <RegisterForm register={editing} onSubmit={(values) => onSave(editing, values)} onCancel={close} />}
      </PosDialog>
    </Stack>
  );
}
