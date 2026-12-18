import { z } from 'zod';
import { filled, gte, int, lte, maxLen, minLen, num, obj, shape, str, trim, uppercase } from '@utils/zod-fields';
import { OFFLINE_PLAN_METHODS, PAID_VENUE_PLANS, VENUE_PLANS } from './venuePlan.constants';

const id = (message: string) => str(z.string().check(filled(message)), { required: message, transforms: [trim] });
const venueId = () => id('Choose a venue');
const paidPlan = () => str(z.string(), { required: 'Choose a plan', oneOf: [...PAID_VENUE_PLANS] });
const paise = (label: string) =>
  num(z.number().check(int(`${label} must be a whole number`), gte(100, `${label} must be at least ₹1`), lte(100_000_000, `${label} is too large`)), {
    required: `${label} is required`,
    typeError: `${label} must be a number`,
  });

export const planPurchaseSchema = obj(shape({ venue_id: venueId(), plan: paidPlan() }));

export const planChoiceSchema = obj(
  shape({ venue_id: venueId(), plan: str(z.string(), { required: 'Choose a plan', oneOf: [...VENUE_PLANS] }) })
);

export const planConfirmSchema = obj(
  shape({
    purchase_id: id('This payment was not found'),
    razorpay_payment_id: id('The payment id is missing'),
    razorpay_signature: id('The payment signature is missing'),
  })
);

/** The reference is upper-cased so one bank slip typed two ways is still one slip. */
export const planPaymentSchema = obj(
  shape({
    venue_id: venueId(),
    plan: paidPlan(),
    method: str(z.string(), { required: 'Choose how the money was paid', oneOf: [...OFFLINE_PLAN_METHODS] }),
    amount_paise: paise('Amount received'),
    reference: str(
      z.string().check(filled('Enter the payment reference or receipt number'), minLen(3, 'Enter the full reference number'), maxLen(60, 'Keep the reference under 60 characters')),
      { required: 'Enter the payment reference or receipt number', transforms: [trim, uppercase] }
    ),
    note: str(z.string().check(maxLen(500, 'Keep the note under 500 characters')).optional(), { transforms: [trim] }),
  })
);

export const planPriceSchema = obj(shape({ plan: paidPlan(), annual_price_paise: paise('Yearly price') }));
