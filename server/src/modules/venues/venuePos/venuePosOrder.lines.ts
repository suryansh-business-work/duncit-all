import { Types } from 'mongoose';
import { z } from 'zod';
import type { IVenueFoodItem } from '@modules/venues/venue/venue.model';
import { idField } from '@modules/venues/venueDevice/venueSmart.shared';
import { POS_ERROR, POS_LIMITS } from './venuePos.constants';
import { posBill, posLinePaise, type PosDiscount } from './venuePos.math';
import type { IVenueFoodModifierGroup } from './venuePos.menu';
import { badField, fail, money } from './venuePos.shared';
import type { IPosDiscount, IPosLine, IPosModifierPick, IVenuePosOrder } from './venuePosOrder.model';

/**
 * A bill's lines priced from the venue's OWN menu — the register sends what was
 * picked (dish, size, modifiers, quantity), never a price — and the bill's
 * totals priced from its lines through the shared math.
 */

export const lineInputSchema = z.object({
  line_id: idField('Choose a valid line').nullish(),
  dish_id: idField('Choose a dish from the menu'),
  size: z.string().trim().max(40).nullish(),
  modifiers: z
    .array(z.object({ group: z.string().trim().min(1).max(40), option: z.string().trim().min(1).max(40) }), { error: 'Choose valid modifiers' })
    .max(30)
    .nullish(),
  note: z.string().trim().max(POS_LIMITS.lineNote, { message: `Keep each item note under ${POS_LIMITS.lineNote} characters` }).nullish(),
  qty: z.number({ error: 'Choose a quantity' }).int({ message: 'Choose a whole quantity' }).min(1, { message: 'Choose at least 1' }).max(999),
});
export type PosLineInputRaw = z.output<typeof lineInputSchema>;

export const linesField = z.array(lineInputSchema).max(POS_LIMITS.linesPerOrder, { message: `A bill can hold at most ${POS_LIMITS.linesPerOrder} lines` });

/** A menu price (rupees, 2 dp) in whole paise. */
export const paiseOf = (rupees: number) => Math.round(rupees * 100);

function unitFor(dish: IVenueFoodItem, size: string, field: string): { unit: number; size: string } {
  const sizes = dish.sizes ?? [];
  if (sizes.length === 0) {
    if (size) badField(`${field}.size`, `${dish.name} comes in one size`);
    return { unit: paiseOf(dish.price), size: '' };
  }
  const picked = sizes.find((each) => each.name.toLowerCase() === size.toLowerCase());
  return picked ? { unit: paiseOf(picked.price), size: picked.name } : badField(`${field}.size`, `Choose a size of ${dish.name}`);
}

function groupPicks(group: IVenueFoodModifierGroup, wanted: { group: string; option: string }[], field: string, dish: string) {
  const mine = wanted.filter((pick) => pick.group.toLowerCase() === group.name.toLowerCase());
  if (group.required && mine.length === 0) badField(`${field}.modifiers`, `Choose ${group.name} for ${dish}`);
  if (group.choose === 'ONE' && mine.length > 1) badField(`${field}.modifiers`, `Choose one ${group.name} for ${dish}`);
  if (new Set(mine.map((pick) => pick.option.toLowerCase())).size !== mine.length) badField(`${field}.modifiers`, `${group.name} was picked twice`);
  return mine.map((pick) => {
    const option = group.options.find((each) => each.name.toLowerCase() === pick.option.toLowerCase());
    if (!option) return badField(`${field}.modifiers`, `${pick.option} is not a ${group.name} choice for ${dish}`);
    return { group: group.name, name: option.name, price_paise: paiseOf(option.price) };
  });
}

function modifiersFor(dish: IVenueFoodItem, wanted: { group: string; option: string }[], field: string): IPosModifierPick[] {
  const groups = dish.modifier_groups ?? [];
  const unknown = wanted.find((pick) => !groups.some((group) => group.name.toLowerCase() === pick.group.toLowerCase()));
  if (unknown) badField(`${field}.modifiers`, `${dish.name} has no ${unknown.group} choice`);
  return groups.flatMap((group) => groupPicks(group, wanted, field, dish.name));
}

/**
 * One unsent line, priced from the menu. Keeps the id of the line it replaces.
 * `alreadySold` prices a sale the register made offline: it happened, so a dish
 * sold out since is still priced, never refused.
 */
export function priceLine(menu: ReadonlyMap<string, IVenueFoodItem>, input: PosLineInputRaw, index: number, keepId?: Types.ObjectId, alreadySold = false): IPosLine {
  const field = `lines.${index}`;
  const dish = menu.get(input.dish_id);
  if (!dish) return badField(`${field}.dish_id`, 'That dish is no longer on the menu');
  if (!alreadySold && (dish.is_available === false || dish.sold_out === true)) fail(POS_ERROR.dishUnavailable, `${dish.name} is not available right now`);
  const { unit, size } = unitFor(dish, input.size ?? '', field);
  const modifiers = modifiersFor(dish, input.modifiers ?? [], field);
  const priced = money(() => posLinePaise({ unit_paise: unit, modifier_paise: modifiers.map((m) => m.price_paise), qty: input.qty }));
  return {
    _id: keepId ?? new Types.ObjectId(),
    dish_id: dish._id,
    name: dish.name,
    size,
    modifiers,
    note: input.note ?? '',
    qty: input.qty,
    unit_paise: priced.unit_paise,
    line_paise: priced.line_paise,
    station: dish.station ?? 'KITCHEN',
    kot_id: null,
    voided: false,
    voided_at: null,
  };
}

/** A line as plain data — a subdocument read off a bill, copied field by field to be written back. */
export const plainLine = (line: IPosLine): IPosLine => ({
  _id: line._id,
  dish_id: line.dish_id,
  name: line.name,
  size: line.size,
  modifiers: line.modifiers.map((each) => ({ group: each.group, name: each.name, price_paise: each.price_paise })),
  note: line.note,
  qty: line.qty,
  unit_paise: line.unit_paise,
  line_paise: line.line_paise,
  station: line.station,
  kot_id: line.kot_id,
  voided: line.voided,
  voided_at: line.voided_at,
});

export const menuOf = (menu: readonly IVenueFoodItem[]) => new Map(menu.map((dish) => [dish._id.toHexString(), dish]));

export const mathDiscount = (discount: Pick<IPosDiscount, 'kind' | 'value'> | null | undefined): PosDiscount | null => {
  if (!discount) return null;
  return discount.kind === 'AMOUNT' ? { kind: 'AMOUNT', amount_paise: discount.value } : { kind: 'PERCENT', percent: discount.value };
};

/** The bill's totals from its live lines, its discount and the tax it was opened with. */
export function totalsOf(order: Pick<IVenuePosOrder, 'tax_mode' | 'gst_pct'>, lines: readonly IPosLine[], discount: IPosDiscount | null) {
  const bill = money(() =>
    posBill({
      lines: lines.filter((line) => !line.voided).map((line) => ({ unit_paise: line.unit_paise, qty: line.qty })),
      discount: mathDiscount(discount),
      tax: { tax_mode: order.tax_mode, gst_pct: order.gst_pct },
    })
  );
  return {
    subtotal_paise: bill.subtotal_paise,
    discount_paise: bill.discount_paise,
    taxable_paise: bill.taxable_paise,
    tax_paise: bill.tax_paise,
    total_paise: bill.total_paise,
    discount: discount ? { ...discount, amount_paise: bill.discount_paise } : null,
  };
}

/** Money already in (confirmed) or on its way (a UPI QR still open): what a bill may never drop below. */
export const committedPaise = (order: Pick<IVenuePosOrder, 'payments'>) =>
  order.payments.filter((payment) => payment.status !== 'FAILED').reduce((sum, payment) => sum + payment.amount_paise, 0);

export const confirmedPaise = (order: Pick<IVenuePosOrder, 'payments'>) =>
  order.payments.filter((payment) => payment.status === 'CONFIRMED').reduce((sum, payment) => sum + payment.amount_paise, 0);
