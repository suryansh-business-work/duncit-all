import { useId } from 'react';
import { useMutation } from '@apollo/client/react';
import { Dialog, DialogContent, DialogTitle } from '@mui/material';
import { useFloorCopy } from '../common/copy';
import { useSmartAction } from '../common/useSmartAction';
import { TableForm, toSaveVenueTableInput, type EditableVenueTable, type VenueTableFormValues } from './forms/table';
import { WEB_SAVE_TABLE } from './tables.documents';

interface Props {
  venueId: string;
  /** The table being edited, or null to add one. */
  table: EditableVenueTable | null;
  onClose: () => void;
  /** After a save went through: the caller reloads what it shows. */
  onSaved: () => void;
}

/** Add a table, or edit one, in a dialog over the floor plan or the table's page. */
export default function TableFormDialog({ venueId, table, onClose, onSaved }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const titleId = useId();
  const [save] = useMutation(WEB_SAVE_TABLE);
  const action = useSmartAction(t, 'venueSmartFloor.form.saveFailed', 'saveTable');
  const submit = async (values: VenueTableFormValues) => {
    const input = toSaveVenueTableInput(venueId, table?.id ?? null, values);
    const saved = await action.run(() => save({ variables: { input } }));
    if (saved) onSaved();
  };
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs" aria-labelledby={titleId} data-testid="table-dialog">
      <DialogTitle id={titleId}>{t(table ? 'venueSmartFloor.form.editTitle' : 'venueSmartFloor.form.addTitle')}</DialogTitle>
      <DialogContent>
        <TableForm table={table} error={action.error} onSubmit={submit} onCancel={onClose} />
      </DialogContent>
    </Dialog>
  );
}
