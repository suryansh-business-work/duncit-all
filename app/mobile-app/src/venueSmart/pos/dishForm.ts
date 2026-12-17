import { POS_MAX_QTY } from '@duncit/venue-food/pos';
import { z } from 'zod';

import { VenueFoodModifierChoice, type VsPosMenuQuery } from '@/generated/graphql/graphql';

import type { CartPick, NewCartLine } from './cart';

export type MenuDish = VsPosMenuQuery['venuePosMenu']['dishes'][number];

type Translate = (key: string, options?: { vars: Record<string, string | number> }) => string;

/** A line note's length (POS_LIMITS.lineNote). */
export const NOTE_MAX = 120;

/** What the customise sheet holds: the size, each modifier group's picks (by the group's place), a note and how many. */
export interface DishValues {
  size: string;
  picks: string[][];
  note: string;
  qty: number;
}

/** One group's picks (none when the list is shorter). */
export const picksAt = (picks: readonly string[][], index: number): readonly string[] =>
  picks[index] ?? [];

/** A dish that needs no choices goes straight onto the bill. */
export const hasChoices = (dish: MenuDish) =>
  dish.sizes.length > 0 || dish.modifier_groups.length > 0;

export const dishDefaults = (dish: MenuDish): DishValues => ({
  size: dish.sizes[0]?.name ?? '',
  picks: dish.modifier_groups.map(() => []),
  note: '',
  qty: 1,
});

/** A required group needs a pick; a size must be picked when the dish has sizes. */
export function dishSchema(t: Translate, dish: MenuDish) {
  return z.object({
    size:
      dish.sizes.length > 0
        ? z.string().min(1, { error: t('venueSmartPos.dish.pickSize') })
        : z.string(),
    picks: z.array(z.array(z.string())).superRefine((picks, ctx) => {
      dish.modifier_groups.forEach((group, index) => {
        if (group.required && picksAt(picks, index).length === 0) {
          ctx.addIssue({
            code: 'custom',
            path: [index],
            message: t('venueSmartPos.dish.pickOne', { vars: { group: group.name } }),
          });
        }
      });
    }),
    note: z
      .string()
      .trim()
      .max(NOTE_MAX, { error: t('venueSmartPos.common.tooLong', { vars: { max: NOTE_MAX } }) }),
    qty: z.number().int().min(1).max(POS_MAX_QTY),
  });
}

/** Tapping an option: a one-choice group swaps it (or clears it when not required), a many-choice group toggles it. */
export function togglePick(
  group: MenuDish['modifier_groups'][number],
  current: readonly string[],
  option: string,
): string[] {
  const on = current.includes(option);
  if (group.choose === VenueFoodModifierChoice.Many)
    return on ? current.filter((name) => name !== option) : [...current, option];
  if (on) return group.required ? [option] : [];
  return [option];
}

/** The sheet's answer as a cart line, priced from the menu for the preview. */
export function toCartLine(dish: MenuDish, values: DishValues): NewCartLine {
  const size = dish.sizes.find((item) => item.name === values.size);
  const modifiers: CartPick[] = dish.modifier_groups.flatMap((group, index) =>
    picksAt(values.picks, index).map((option) => ({
      group: group.name,
      option,
      price_paise: group.options.find((item) => item.name === option)?.price_paise ?? 0,
    })),
  );
  return {
    dish_id: dish.id,
    name: dish.name,
    size: size?.name ?? null,
    modifiers,
    note: values.note.trim(),
    qty: values.qty,
    unit_paise: size?.price_paise ?? dish.price_paise,
  };
}
