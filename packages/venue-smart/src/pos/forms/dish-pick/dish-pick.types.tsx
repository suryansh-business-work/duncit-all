import { z } from 'zod';
import { posLinePaise } from '@duncit/venue-food/pos';
import type { LineInput } from '../../desk/lines';
import type { PosDish } from '../../pos.types';
import type { VenueSmartT } from '../../shared/copy';

/** POS_LIMITS.lineNote: an item note's bound. */
export const LINE_NOTE_MAX = 120;

/**
 * A dish as picked at the counter: its size, the options of each choice
 * group (every required group answered, one-only groups with one), and a
 * note for the kitchen — the same rules the server prices the line with.
 */
export function makeDishPickSchema(t: VenueSmartT, dish: PosDish) {
  return z
    .object({
      size: z.string(),
      /** The options picked in each choice group, in the menu's group order. */
      picks: z.array(z.array(z.string())),
      note: z
        .string()
        .trim()
        .max(LINE_NOTE_MAX, t('venueSmartWebPos.common.reasonTooLong', { vars: { max: LINE_NOTE_MAX } })),
    })
    .superRefine((values, ctx) => {
      dish.modifier_groups.forEach((group, index) => {
        const chosen = values.picks[index] ?? [];
        if ((group.required && chosen.length === 0) || (group.choose === 'ONE' && chosen.length > 1)) {
          ctx.addIssue({ code: 'custom', path: ['picks', index], message: t('venueSmartWebPos.menu.pickRequired', { vars: { group: group.name } }) });
        }
      });
    });
}

export type DishPickValues = z.infer<ReturnType<typeof makeDishPickSchema>>;

export const dishPickDefaults = (dish: PosDish): DishPickValues => ({
  size: dish.sizes[0]?.name ?? '',
  picks: dish.modifier_groups.map(() => []),
  note: '',
});

/** The price of one, previewed with the shared POS math from the size and the options picked. */
export function pickPrice(dish: PosDish, values: Pick<DishPickValues, 'size' | 'picks'>): number {
  const unit = dish.sizes.find((size) => size.name === values.size)?.price_paise ?? dish.price_paise;
  const extras = dish.modifier_groups.flatMap((group, index) =>
    group.options.filter((option) => (values.picks[index] ?? []).includes(option.name)).map((option) => option.price_paise),
  );
  return posLinePaise({ unit_paise: unit, modifier_paise: extras, qty: 1 }).line_paise;
}

/** The line the server takes: the dish and what was picked, one of it. */
export function toLineInput(dish: PosDish, values: DishPickValues): LineInput {
  const modifiers = dish.modifier_groups.flatMap((group, index) => (values.picks[index] ?? []).map((option) => ({ group: group.name, option })));
  const note = values.note.trim();
  return { dish_id: dish.id, size: values.size || null, modifiers, note: note || null, qty: 1 };
}

/** One option tapped: a one-only group takes it alone; any other group adds or drops it. */
export function togglePick(choose: 'ONE' | 'MANY', chosen: readonly string[], option: string): string[] {
  if (choose === 'ONE') return [option];
  return chosen.includes(option) ? chosen.filter((each) => each !== option) : [...chosen, option];
}

/** A dish that needs a choice before it goes on the bill. */
export const needsPick = (dish: PosDish): boolean => dish.sizes.length > 0 || dish.modifier_groups.length > 0;
