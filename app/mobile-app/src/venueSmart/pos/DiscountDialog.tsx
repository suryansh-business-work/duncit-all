import { useEffect, useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { YStack } from 'tamagui';

import { FormTextField } from '@/components/FormTextField';
import { VenuePosDiscountKind } from '@/generated/graphql/graphql';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useTranslation } from '@/hooks/useTranslation';

import { ActionDialog, type BillActionProps } from './ActionDialog';
import { REASON_MAX } from './amountRules';
import { ChoiceChips } from './ChoiceChips';
import {
  couponCode,
  discountPreview,
  discountSchema,
  discountValue,
  type DiscountValues,
} from './discount';
import { money } from './money';
import { VsPosDiscountDocument } from './mutations';
import { MoneyRow } from './PosBits';
import { usePosRequest } from './usePosRequest';

const EMPTY: DiscountValues = {
  kind: VenuePosDiscountKind.Amount,
  value: '',
  code: '',
  reason: '',
};

/** The longest coupon code (COUPON_CODE in @duncit/regex). */
const CODE_MAX = 30;

/** Take rupees, a percent or a venue coupon off the bill, with why. A paired register asks for a manager's PIN. */
export function DiscountDialog({ open, bill, write, onClose, onDone }: Readonly<BillActionProps>) {
  const { t } = useTranslation();
  const request = usePosRequest();
  const schema = useMemo(() => discountSchema(t), [t]);
  const { control, handleSubmit, reset, setValue } = useForm<DiscountValues>({
    resolver: zodResolver(schema),
    defaultValues: EMPTY,
  });
  const [kind, value] = useWatch({ control, name: ['kind', 'value'] });
  const percent = kind === VenuePosDiscountKind.Percent;
  const coupon = kind === VenuePosDiscountKind.Coupon;

  useEffect(() => {
    if (open) reset(EMPTY);
  }, [open, reset]);

  const submit = handleSubmit((values) =>
    write.run(
      `discount:${bill.id}:${bill.version}:${values.kind}:${values.value}:${values.code}`,
      (opId, approval) =>
        request(VsPosDiscountDocument, {
          input: {
            order_id: bill.id,
            client_op_id: opId,
            kind: values.kind,
            value: discountValue(values),
            coupon_code:
              values.kind === VenuePosDiscountKind.Coupon ? couponCode(values.code) : null,
            reason: values.reason,
            approval,
          },
        }),
      (data) => onDone(data.applyVenuePosDiscount),
    ),
  );
  const preview = discountPreview(bill, { kind, value });

  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      testID="pos-discount"
      title={t('venueSmartPos.discount.title')}
      confirmLabel={t('venueSmartPos.discount.apply')}
      onConfirm={() => fireAndForget(submit())}
      busy={write.busy !== null}
      error={write.error}
    >
      <YStack gap={14}>
        <ChoiceChips
          testID="pos-discount-kind"
          label={t('venueSmartPos.discount.kind')}
          choices={[
            { value: VenuePosDiscountKind.Amount, label: t('venueSmartPos.discount.amount') },
            { value: VenuePosDiscountKind.Percent, label: t('venueSmartPos.discount.percent') },
            { value: VenuePosDiscountKind.Coupon, label: t('venueSmartPos.discount.coupon') },
          ]}
          picked={[kind]}
          onPick={(next) => setValue('kind', next)}
        />
        {coupon ? (
          <FormTextField
            control={control}
            name="code"
            label={t('venueSmartPos.discount.code')}
            hint={t('venueSmartPos.discount.codeHint')}
            autoCapitalize="characters"
            maxLength={CODE_MAX}
            required
          />
        ) : (
          <FormTextField
            control={control}
            name="value"
            label={t(
              percent
                ? 'venueSmartPos.discount.percentLabel'
                : 'venueSmartPos.discount.amountLabel',
            )}
            keyboardType="number-pad"
            digitsOnly
            required
          />
        )}
        <FormTextField
          control={control}
          name="reason"
          label={t('venueSmartPos.discount.reason')}
          hint={t('venueSmartPos.discount.reasonHint')}
          maxLength={REASON_MAX}
          required
        />
        <MoneyRow label={t('venueSmartPos.bill.total')} value={money(bill.total_paise)} />
        {preview === null ? null : (
          <MoneyRow
            testID="pos-discount-preview"
            label={t('venueSmartPos.discount.newTotal')}
            value={money(preview)}
            strong
          />
        )}
      </YStack>
    </ActionDialog>
  );
}
