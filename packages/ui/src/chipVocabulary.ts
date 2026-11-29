import type { StatusChipColor } from './StatusChip';

/** One value of a closed set (a status, a kind…): its localization key and the chip colour it is drawn in. */
export interface ChipVocabularyEntry {
  key: string;
  color: StatusChipColor;
}

export type ChipVocabulary = Readonly<Record<string, ChipVocabularyEntry>>;

/** The chip colour each vocabulary value is drawn in — a StatusChip `colorMap`. */
export function vocabularyColors(vocabulary: ChipVocabulary): Record<string, StatusChipColor> {
  return Object.fromEntries(Object.entries(vocabulary).map(([value, entry]) => [value, entry.color]));
}

/** The `enum` column / select options for a vocabulary, in the reader's language. */
export function vocabularyOptions(vocabulary: ChipVocabulary, t: (key: string) => string): { value: string; label: string }[] {
  return Object.entries(vocabulary).map(([value, entry]) => ({ value, label: t(entry.key) }));
}
