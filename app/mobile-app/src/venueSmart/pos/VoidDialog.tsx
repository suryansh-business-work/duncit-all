import { useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';

import { FormTextField } from '@/components/FormTextField';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useTranslation } from '@/hooks/useTranslation';

import { ActionDialog, type BillActionProps } from './ActionDialog';
import { REASON_MAX, reasonText } from './amountRules';
import { VsPosVoidDocument } from './mutations';
import { usePosRequest } from './usePosRequest';

/** Cancel a bill nothing was paid on, with why. A paired register asks for a manager's PIN. */
export function VoidDialog({ open, bill, write, onClose, onDone }: Readonly<BillActionProps>) {
  const { t } = useTranslation();
  const request = usePosRequest();
  const schema = useMemo(() => z.object({ reason: reasonText(t) }), [t]);
  const { control, handleSubmit, reset } = useForm<{ reason: string }>({
    resolver: zodResolver(schema),
    defaultValues: { reason: '' },
  });

  useEffect(() => {
    if (open) reset({ reason: '' });
  }, [open, reset]);

  const submit = handleSubmit((values) =>
    write.run(
      `void:${bill.id}:${bill.version}`,
      (opId, approval) =>
        request(VsPosVoidDocument, {
          input: { order_id: bill.id, client_op_id: opId, reason: values.reason, approval },
        }),
      (data) => onDone(data.voidVenuePosOrder),
    ),
  );

  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      testID="pos-void"
      title={t('venueSmartPos.void.title')}
      subtitle={t('venueSmartPos.void.body')}
      confirmLabel={t('venueSmartPos.void.confirm')}
      onConfirm={() => fireAndForget(submit())}
      busy={write.busy !== null}
      error={write.error}
      danger
    >
      <FormTextField
        control={control}
        name="reason"
        label={t('venueSmartPos.void.reason')}
        maxLength={REASON_MAX}
        required
      />
    </ActionDialog>
  );
}
