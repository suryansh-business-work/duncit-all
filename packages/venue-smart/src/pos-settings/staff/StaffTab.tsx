import { useCallback, useMemo, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Stack, Typography } from '@mui/material';
import PersonAddIcon from '@mui/icons-material/PersonAdd';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { fireAndForget } from '@duncit/logs';
import { DuncitTable, clientTableFetch } from '@duncit/table';
import { PinnedAction } from '@duncit/ui/pinned-action';
import { POS_STAFF } from '../../pos/pos.documents';
import type { PosStaff } from '../../pos/pos.types';
import { useVenueSmartCopy } from '../../pos/shared/copy';
import LoadState from '../../pos/shared/LoadState';
import { useSmartHost, useReread } from '../../common/host';
import PosDialog from '../../pos/shared/PosDialog';
import { StaffForm, type StaffValues } from '../forms/staff';
import { StaffPinForm, type StaffPinValues } from '../forms/staff-pin';
import { REMOVE_STAFF, SAVE_STAFF, SET_STAFF_PIN } from '../settings.documents';
import { useSettingsWrite } from '../useSettingsWrite';
import { useIsPhone } from '../../common/phone';
import { PhoneCard } from '../phone/phoneParts';
import { staffOnPhone } from '../phone/phoneRows';
import StaffPhoneActions from './StaffPhoneActions';
import { staffColumns } from './staffColumns';

type Dialog = { kind: 'edit'; staff: PosStaff | null } | { kind: 'pin'; staff: PosStaff } | null;

const REFRESH = { refetchQueries: ['WebPosStaff'] };
const getRowId = (row: PosStaff) => row.id;

/** The people who work the counter and the kitchen: add, edit, set a PIN, switch off. A PIN is typed here and never shown again. */
export default function StaffTab({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useVenueSmartCopy();
  const { logger } = useSmartHost();
  const reread = useReread();
  const isPhone = useIsPhone();
  const confirm = useConfirm();
  const [dialog, setDialog] = useState<Dialog>(null);
  const { data, error, refetch } = useQuery(POS_STAFF, { variables: { venue_id: venueId }, fetchPolicy: 'cache-and-network' });
  const [saveStaff] = useMutation(SAVE_STAFF, REFRESH);
  const [setPin] = useMutation(SET_STAFF_PIN, REFRESH);
  const [removeStaff] = useMutation(REMOVE_STAFF, REFRESH);
  const rows = useMemo(() => data?.venueStaffMembers ?? [], [data]);

  const write = useSettingsWrite();
  const removeOne = useCallback(
    async (staff: PosStaff) => {
      const sure = await confirm({
        title: t('venueSmartWebPos.settings.staff.removeTitle', { vars: { name: staff.name } }),
        message: t('venueSmartWebPos.settings.staff.removeBody'),
        confirmLabel: t('venueSmartWebPos.settings.staff.remove'),
        destructive: true,
        outlined: true,
      });
      if (!sure) return;
      await write(
        () => removeStaff({ variables: { venue_id: venueId, staff_id: staff.id } }),
        t('venueSmartWebPos.settings.staff.removed', { vars: { name: staff.name } }),
      );
    },
    [t, confirm, removeStaff, venueId, write],
  );
  const handlers = useMemo(
    () => ({
      onEdit: (staff: PosStaff) => setDialog({ kind: 'edit', staff }),
      onPin: (staff: PosStaff) => setDialog({ kind: 'pin', staff }),
      onRemove: (staff: PosStaff) => fireAndForget(removeOne(staff), logger, 'venue-smart', 'pos.settings.staff.remove'),
    }),
    [removeOne, logger],
  );
  const columns = useMemo(() => {
    const all = staffColumns(t, handlers);
    return isPhone ? staffOnPhone(all, t) : all;
  }, [t, handlers, isPhone]);
  const fetchRows = useMemo(() => clientTableFetch(rows, (row) => row.name, columns), [rows, columns]);

  const close = () => setDialog(null);
  const onSave = async (staff: PosStaff | null, values: StaffValues) => {
    const input = { ...(staff ? { staff_id: staff.id, active: values.active } : {}), name: values.name, role: values.role };
    if (await write(() => saveStaff({ variables: { venue_id: venueId, input } }), t('venueSmartWebPos.settings.staff.saved'))) close();
  };
  const onPin = async (staff: PosStaff, values: StaffPinValues) => {
    const input = { staff_id: staff.id, pin: values.pin };
    if (await write(() => setPin({ variables: { venue_id: venueId, input } }), t('venueSmartWebPos.settings.staff.pinSaved'))) close();
  };

  const removeFromSheet = (staff: PosStaff) => {
    close();
    handlers.onRemove(staff);
  };

  return (
    <Stack spacing={1.5} data-testid="settings-staff">
      {isPhone ? (
        <Typography variant="body2" color="text.secondary">
          {t('venueSmartPos.staff.hint')}
        </Typography>
      ) : null}
      <PinnedAction testId="staff-add-bar">
        <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
          <DuncitButton variant="contained" startIcon={<PersonAddIcon />} onClick={() => setDialog({ kind: 'edit', staff: null })} data-testid="staff-add">
            {t('venueSmartWebPos.settings.staff.add')}
          </DuncitButton>
        </Stack>
      </PinnedAction>
      <LoadState loading={!data} error={data ? null : error} onRetry={reread(refetch, 'pos.settings.staff')} testId="settings-staff">
        <PhoneCard>
          <DuncitTable
            tableId="venue-smart-pos-staff"
            columns={columns}
            fetchRows={fetchRows}
            getRowId={getRowId}
            onRowClick={isPhone ? handlers.onEdit : undefined}
            emptyText={t('venueSmartWebPos.settings.staff.empty')}
            ariaLabel={t('venueSmartWebPos.settings.staffTab')}
          />
        </PhoneCard>
      </LoadState>
      <PosDialog
        open={dialog?.kind === 'edit'}
        title={dialog?.staff ? t('venueSmartWebPos.settings.staff.editTitle', { vars: { name: dialog.staff.name } }) : t('venueSmartWebPos.settings.staff.addTitle')}
        onClose={close}
        testId="staff-dialog"
      >
        {dialog?.kind === 'edit' ? (
          <StaffForm
            staff={dialog.staff}
            onSubmit={(values) => onSave(dialog.staff, values)}
            onCancel={close}
            extra={isPhone && dialog.staff ? <StaffPhoneActions staff={dialog.staff} onPin={handlers.onPin} onRemove={removeFromSheet} /> : null}
          />
        ) : null}
      </PosDialog>
      <PosDialog
        open={dialog?.kind === 'pin'}
        title={dialog?.kind === 'pin' ? t('venueSmartWebPos.settings.staff.pinTitle', { vars: { name: dialog.staff.name } }) : ''}
        onClose={close}
        testId="staff-pin-dialog"
      >
        {dialog?.kind === 'pin' ? <StaffPinForm onSubmit={(values) => onPin(dialog.staff, values)} onCancel={close} /> : null}
      </PosDialog>
    </Stack>
  );
}
