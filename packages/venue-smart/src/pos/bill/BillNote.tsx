import { useState } from 'react';
import { Stack, Typography } from '@mui/material';
import NoteIcon from '@mui/icons-material/StickyNote2';
import { DuncitButton } from '@duncit/buttons';
import type { BillActions } from '../desk/useBillActions';
import { NoteForm, type NoteValues } from '../forms/note';
import type { PosOrder } from '../pos.types';
import { useVenueSmartCopy } from '../shared/copy';
import PosDialog from '../shared/PosDialog';

interface Props {
  order: PosOrder;
  /** The bill can still change (open or held). */
  live: boolean;
  actions: BillActions;
}

/** The order's note for the kitchen on its bill, with Add or Change while the bill is open or held. */
export default function BillNote({ order, live, actions }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  const [editing, setEditing] = useState(false);
  const close = () => setEditing(false);
  const save = async ({ note }: NoteValues) => {
    if (await actions.setNote(order, note)) close();
  };
  if (!live && !order.note) return null;
  return (
    <Stack spacing={0.5} sx={{ alignItems: 'flex-start' }}>
      {order.note ? (
        <Typography variant="body2" data-testid="pos-bill-note">
          {t('venueSmartOrders.card.note', { vars: { note: order.note } })}
        </Typography>
      ) : null}
      {live ? (
        <DuncitButton size="small" startIcon={<NoteIcon />} disabled={actions.busy} onClick={() => setEditing(true)} data-testid="pos-bill-note-edit">
          {t(order.note ? 'venueSmartPos.note.change' : 'venueSmartPos.note.add')}
        </DuncitButton>
      ) : null}
      <PosDialog open={editing} title={t('venueSmartPos.note.title')} onClose={close} testId="note-dialog">
        <NoteForm initial={order.note ?? ''} onSubmit={save} onCancel={close} />
      </PosDialog>
    </Stack>
  );
}
