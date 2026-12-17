import { posCashChange } from '@duncit/venue-food/pos';

import { rupeesToPaise } from './money';

/** ₹100, ₹500 and ₹2,000 notes: what a guest usually hands over. */
const NOTES_PAISE = [10_000, 50_000, 200_000] as const;

/** Exact, then the amount rounded up to the next ₹100, ₹500 and ₹2,000 — each once, smallest first. */
export function cashSuggestions(duePaise: number): number[] {
  const rounded = NOTES_PAISE.map((note) => Math.ceil(duePaise / note) * note);
  return [...new Set([duePaise, ...rounded])]
    .filter((paise) => paise >= duePaise)
    .sort((a, b) => a - b);
}

/** The change for what was typed, by the shared POS math; null while it is not a whole amount or is short. */
export function changeFor(duePaise: number, tenderedText: string): number | null {
  const tendered = rupeesToPaise(tenderedText);
  if (tendered === null || tendered < duePaise) return null;
  return posCashChange(duePaise, tendered);
}
