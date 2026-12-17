import type { PosLine } from '../pos.types';

/** What a line is made of when it is sent back: the dish and what was picked — never a price (the server prices from the menu). */
export interface LineInput {
  line_id?: string;
  dish_id: string;
  size?: string | null;
  modifiers?: { group: string; option: string }[];
  note?: string | null;
  qty: number;
}

/** A line the kitchen has not seen yet: it can still change. */
export const isOpenLine = (line: PosLine): boolean => !line.sent && !line.voided;

const toInput = (line: PosLine): LineInput => ({
  line_id: line.id,
  dish_id: line.dish_id,
  size: line.size,
  modifiers: line.modifiers.map((pick) => ({ group: pick.group, option: pick.name })),
  note: line.note,
  qty: line.qty,
});

/** The bill's unsent lines as the server takes them back. */
export const openLineInputs = (lines: readonly PosLine[]): LineInput[] => lines.filter(isOpenLine).map(toInput);

/** The unsent lines with one line's quantity changed; at 0 it leaves the bill. */
export function withQty(lines: readonly PosLine[], lineId: string, qty: number): LineInput[] {
  return openLineInputs(lines)
    .map((line) => (line.line_id === lineId ? { ...line, qty } : line))
    .filter((line) => line.qty > 0);
}
