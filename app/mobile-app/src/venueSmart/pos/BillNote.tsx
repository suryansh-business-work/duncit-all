import { useEffect, useMemo, useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { VENUE_POS_NOTE_MAX } from '@duncit/utils';
import { Text, YStack } from 'tamagui';
import { z } from 'zod';

import { DuncitButton } from '@/components/DuncitButton';
import { FormTextField } from '@/components/FormTextField';
import type { VsPosBillFragment } from '@/generated/graphql/graphql';
import { useThemeColors } from '@/hooks/useThemeColors';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useTranslation } from '@/hooks/useTranslation';

import { ActionDialog, type BillActionProps } from './ActionDialog';
import { isLiveBill } from './billText';
import { cartFromBill, toLineInputs } from './cart';
import { VsPosUpdateLinesDocument } from './mutations';
import { usePosRequest } from './usePosRequest';
import type { PosWrite } from './usePosWrite';

/** The whole order's note for the kitchen; empty takes it off. The items stay as they are. */
function NoteDialog({ open, bill, write, onClose, onDone }: Readonly<BillActionProps>) {
  const { t } = useTranslation();
  const request = usePosRequest();
  const schema = useMemo(
    () =>
      z.object({
        note: z
          .string()
          .trim()
          .max(VENUE_POS_NOTE_MAX, {
            error: t('venueSmartPos.common.tooLong', { vars: { max: VENUE_POS_NOTE_MAX } }),
          }),
      }),
    [t],
  );
  const saved = bill.note ?? '';
  const { control, handleSubmit, reset } = useForm<{ note: string }>({
    resolver: zodResolver(schema),
    defaultValues: { note: saved },
  });

  useEffect(() => {
    if (open) reset({ note: saved });
  }, [open, reset, saved]);

  const submit = handleSubmit(({ note }) =>
    write.run(
      `note:${bill.id}:${bill.version}:${note}`,
      (opId, approval) =>
        request(VsPosUpdateLinesDocument, {
          input: {
            order_id: bill.id,
            client_op_id: opId,
            expected_version: bill.version,
            lines: toLineInputs(cartFromBill(bill)),
            note,
            approval,
          },
        }),
      (data) => onDone(data.updateVenuePosOrderLines),
    ),
  );

  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      testID="pos-note"
      title={t('venueSmartPos.note.title')}
      confirmLabel={t('venueSmartPos.common.save')}
      onConfirm={() => fireAndForget(submit())}
      busy={write.busy !== null}
      error={write.error}
    >
      <FormTextField
        control={control}
        name="note"
        label={t('venueSmartPos.note.title')}
        hint={t('venueSmartPos.note.hint')}
        maxLength={VENUE_POS_NOTE_MAX}
      />
    </ActionDialog>
  );
}

interface Props {
  bill: VsPosBillFragment;
  write: PosWrite;
  onBill: (next: VsPosBillFragment) => void;
}

/** The order's note for the kitchen on its bill, with Add or Change while the bill is open or on hold. */
export function BillNote({ bill, write, onBill }: Readonly<Props>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { color } = useThemeColors();
  const live = isLiveBill(bill.status);
  const close = () => setOpen(false);
  if (!live && !bill.note) return null;
  return (
    <YStack gap={8}>
      {bill.note ? (
        <Text testID="pos-bill-note" fontSize={15} color="$color">
          {t('venueSmartOrders.card.note', { vars: { note: bill.note } })}
        </Text>
      ) : null}
      {live ? (
        <DuncitButton
          testID="pos-bill-note-edit"
          label={t(bill.note ? 'venueSmartPos.note.change' : 'venueSmartPos.note.add')}
          variant="outline"
          tone="neutral"
          fullWidth
          icon={<MaterialIcons name="edit-note" size={18} color={color} />}
          disabled={write.busy !== null}
          onPress={() => setOpen(true)}
        />
      ) : null}
      <NoteDialog
        open={open}
        bill={bill}
        write={write}
        onClose={close}
        onDone={(next) => {
          close();
          onBill(next);
        }}
      />
    </YStack>
  );
}
