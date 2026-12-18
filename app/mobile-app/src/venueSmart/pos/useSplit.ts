import { useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { posFirstShare, posItemsShare, posShareItems, posSharesFor } from '@duncit/venue-food/pos';
import { z } from 'zod';

import type { VsPosBillFragment } from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';

import { requiredRupees } from './amountRules';
import { money, toPaise } from './money';

/** All at once, an equal share ("2" is 1 of 2), an amount typed in, or the items this guest had. */
export type SplitBy = 'all' | 'other' | 'items' | `${number}`;

/** Whole rupees from 1 up to what is due. */
function useTypedAmount(due: number) {
  const { t } = useTranslation();
  const schema = useMemo(
    () =>
      z.object({
        amount: requiredRupees(t)
          .refine((text) => toPaise(text) !== 0, { error: t('venueSmartPos.pay.amountZero') })
          .refine((text) => toPaise(text) <= due, {
            error: t('venueSmartPos.pay.amountTooHigh', { vars: { amount: money(due) } }),
          }),
      }),
    [t, due],
  );
  const form = useForm<{ amount: string }>({
    resolver: zodResolver(schema),
    mode: 'onChange',
    defaultValues: { amount: '' },
  });
  const typed = schema.safeParse({ amount: useWatch({ control: form.control, name: 'amount' }) });
  return { form, paise: typed.success ? toPaise(typed.data.amount) : 0 };
}

/**
 * How the bill is split, and what THIS payment takes: everything due, an equal
 * share, an amount typed in, or the items picked (with the same share of the
 * discount and tax). 0 means nothing is chosen yet, so no method is offered.
 */
export function useSplit(bill: VsPosBillFragment) {
  const due = bill.due_paise;
  const [by, setBy] = useState<SplitBy>('all');
  const [picked, setPicked] = useState<string[]>([]);
  const typed = useTypedAmount(due);
  const items = posShareItems(bill);

  const shares = posSharesFor(due);

  const amountNow = () => {
    if (by === 'other') return typed.paise;
    if (by === 'items') return posItemsShare(bill, picked);
    // Everything, and a share the bill is now too small for (it was paid on another phone).
    return shares.includes(Number(by)) ? posFirstShare(due, Number(by)) : due;
  };

  return {
    by,
    setBy,
    shares,
    items,
    /** One item has nothing to split, and neither has a bill whose items are all covered. */
    byItem: items.length > 1 && items.some((item) => !item.taken),
    picked,
    toggle: (lineId: string) =>
      setPicked((now) =>
        now.includes(lineId) ? now.filter((id) => id !== lineId) : [...now, lineId],
      ),
    form: typed.form,
    amount: amountNow(),
    /** The items this payment is for, so no other payment is taken for them. */
    lineIds: by === 'items' ? picked : undefined,
    reset: () => {
      setBy('all');
      setPicked([]);
      typed.form.reset();
    },
  };
}

export type Split = ReturnType<typeof useSplit>;
