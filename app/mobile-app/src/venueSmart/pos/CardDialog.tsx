import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Text, YStack } from 'tamagui';
import { z } from 'zod';

import { FormTextField } from '@/components/FormTextField';
import type { VsPosBillFragment } from '@/generated/graphql/graphql';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useTranslation } from '@/hooks/useTranslation';

import { ActionDialog } from './ActionDialog';
import { money } from './money';
import { VsPosCardDocument } from './mutations';
import { usePosRequest } from './usePosRequest';
import { usePosWrite } from './usePosWrite';

/** The slip reference's length (POS_LIMITS.cardReference). */
const REFERENCE_MAX = 40;

interface Props {
  bill: VsPosBillFragment;
  amount: number;
  /** The items this payment is for, when splitting by item. */
  lineIds?: string[];
  onClose: () => void;
  onBill: (next: VsPosBillFragment) => void;
}

/** Card: swiped on the venue's own machine; this only records it with the slip's reference. */
export function CardDialog({ bill, amount, lineIds, onClose, onBill }: Readonly<Props>) {
  const { t } = useTranslation();
  const request = usePosRequest();
  const write = usePosWrite('card');
  const schema = useMemo(
    () =>
      z.object({
        reference: z
          .string()
          .trim()
          .min(1, { error: t('venueSmartPos.card.referenceRequired') })
          .max(REFERENCE_MAX, {
            error: t('venueSmartPos.common.tooLong', { vars: { max: REFERENCE_MAX } }),
          }),
      }),
    [t],
  );
  const { control, handleSubmit } = useForm<{ reference: string }>({
    resolver: zodResolver(schema),
    defaultValues: { reference: '' },
  });

  const submit = handleSubmit((values) =>
    write.run(
      `card:${bill.id}:${amount}:${values.reference}:${String(lineIds)}`,
      (opId) =>
        request(VsPosCardDocument, {
          input: {
            order_id: bill.id,
            client_op_id: opId,
            amount_paise: amount,
            card_reference: values.reference,
            line_ids: lineIds,
          },
        }),
      (data) => onBill(data.recordVenuePosCardPayment.order),
    ),
  );

  return (
    <ActionDialog
      open
      onClose={onClose}
      testID="pos-card"
      close="below"
      title={t('venueSmartPos.card.title', { vars: { amount: money(amount) } })}
      confirmLabel={t('venueSmartPos.card.confirm')}
      onConfirm={() => fireAndForget(submit())}
      busy={write.busy !== null}
      error={write.error}
    >
      <YStack gap={12}>
        <Text fontSize={15} color="$muted">
          {t('venueSmartPos.card.body')}
        </Text>
        <FormTextField
          control={control}
          name="reference"
          label={t('venueSmartPos.card.reference')}
          maxLength={REFERENCE_MAX}
          required
        />
      </YStack>
    </ActionDialog>
  );
}
