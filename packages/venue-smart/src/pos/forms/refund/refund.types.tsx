import { z } from 'zod';
import type { VenuePosRefundMethod } from '@duncit/gql-types';
import type { VenueSmartT } from '../../shared/copy';
import { rupeesRule } from '../../shared/moneyRules';
import { reasonRule } from '../../shared/pin';

/** Money back on a bill: up to what may still be refunded, to a method the bill can take, with a reason. */
export function makeRefundSchema(t: VenueSmartT, maxPaise: number, methods: readonly VenuePosRefundMethod[], symbol: string) {
  return z.object({
    amount: rupeesRule(t, { maxPaise, symbol }),
    method: z.enum(['ORIGINAL_UPI', 'CASH_DRAWER']).refine((value) => methods.includes(value)),
    reason: reasonRule(t),
  });
}

export type RefundValues = z.infer<ReturnType<typeof makeRefundSchema>>;

/** Where a bill's money can go back: never empty, the till always takes it. */
export type RefundMethods = readonly [VenuePosRefundMethod, ...VenuePosRefundMethod[]];

export const refundDefaults = (methods: RefundMethods): RefundValues => ({ amount: '', method: methods[0], reason: '' });
