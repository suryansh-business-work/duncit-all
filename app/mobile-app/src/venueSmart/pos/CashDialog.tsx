import { useState } from 'react';

import type { VsPosBillFragment } from '@/generated/graphql/graphql';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useTranslation } from '@/hooks/useTranslation';

import { ActionDialog } from './ActionDialog';
import { CashFields, ChangeToGive, useCashForm } from './cashForm';
import { money, toPaise } from './money';
import { VsPosCashDocument } from './mutations';
import { usePosRequest } from './usePosRequest';
import { usePosWrite } from './usePosWrite';

interface Props {
  bill: VsPosBillFragment;
  /** What this payment takes, in paise. */
  amount: number;
  /** The items this payment is for, when splitting by item. */
  lineIds?: string[];
  onClose: () => void;
  onBill: (next: VsPosBillFragment) => void;
}

/** Cash: what the guest handed over, the change to give back (the server's figure), then the bill moves on. */
export function CashDialog({ bill, amount, lineIds, onClose, onBill }: Readonly<Props>) {
  const { t } = useTranslation();
  const request = usePosRequest();
  const write = usePosWrite('cash');
  const cash = useCashForm(amount);
  const [given, setGiven] = useState<{ order: VsPosBillFragment; change: number } | null>(null);

  const submit = cash.form.handleSubmit((values) => {
    const paise = toPaise(values.tendered);
    return write.run(
      `cash:${bill.id}:${amount}:${paise}:${String(lineIds)}`,
      (opId) =>
        request(VsPosCashDocument, {
          input: {
            order_id: bill.id,
            client_op_id: opId,
            amount_paise: amount,
            tendered_paise: paise,
            line_ids: lineIds,
          },
        }),
      ({ recordVenuePosCashPayment: result }) => {
        const back = result.payment?.change_paise ?? 0;
        if (back > 0) setGiven({ order: result.order, change: back });
        else onBill(result.order);
      },
    );
  });

  if (given) {
    return (
      <ActionDialog
        open
        onClose={() => onBill(given.order)}
        testID="pos-cash-done"
        close="none"
        title={t('venueSmartPos.cash.doneTitle')}
        confirmLabel={t('venueSmartPos.common.done')}
        onConfirm={() => onBill(given.order)}
        busy={false}
        error={null}
      >
        <ChangeToGive change={given.change} />
      </ActionDialog>
    );
  }
  return (
    <ActionDialog
      open
      onClose={onClose}
      testID="pos-cash"
      title={t('venueSmartPos.cash.title')}
      confirmLabel={t('venueSmartPos.cash.confirm', { vars: { amount: money(amount) } })}
      onConfirm={() => fireAndForget(submit())}
      busy={write.busy !== null}
      error={write.error}
    >
      <CashFields amount={amount} cash={cash} />
    </ActionDialog>
  );
}
