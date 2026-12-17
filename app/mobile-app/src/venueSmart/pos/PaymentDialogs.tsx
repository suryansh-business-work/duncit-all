import type { VsPosBillFragment } from '@/generated/graphql/graphql';

import { CardDialog } from './CardDialog';
import { CashDialog } from './CashDialog';
import type { PayStep } from './PayMethods';
import { UpiDialog } from './UpiDialog';

interface Props {
  bill: VsPosBillFragment;
  step: PayStep;
  onClose: () => void;
  onBill: (next: VsPosBillFragment) => void;
}

/** The open payment step: UPI, cash or card. Each answers with the server's bill. */
export function PaymentDialogs({ bill, step, onClose, onBill }: Readonly<Props>) {
  if (!step) return null;
  const done = (next: VsPosBillFragment) => {
    onClose();
    onBill(next);
  };
  const props = { bill, amount: step.amount, onClose, onBill: done };
  if (step.method === 'UPI') return <UpiDialog {...props} paymentId={step.paymentId} />;
  if (step.method === 'CARD') return <CardDialog {...props} />;
  return <CashDialog {...props} />;
}
