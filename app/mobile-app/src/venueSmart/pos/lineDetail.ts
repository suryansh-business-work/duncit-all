/** A line's choices in one short line: "Regular · Oat milk · No sugar". Empty when there are none. */
export function lineDetail(line: {
  size: string | null;
  modifiers: readonly string[];
  note: string | null;
}): string {
  return [line.size, ...line.modifiers, line.note]
    .filter((part): part is string => !!part && part.trim() !== '')
    .join(' · ');
}
