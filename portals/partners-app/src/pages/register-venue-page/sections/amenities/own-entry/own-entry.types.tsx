export { makeOwnEntrySchema, type OwnEntryValues } from '@duncit/forms/schemas';

export interface OwnEntryProps {
  /** The list's name, read out on the "+" chip and the input. */
  groupLabel: string;
  maxLength: number;
  /** `optionKey` of every entry already chosen in this list — typing one again is refused. */
  taken: ReadonlySet<string>;
  /** What the input opens with: the owner's search, so a search that found nothing can be added as typed. */
  initial: string;
  onAdd: (entry: string) => void;
  testId: string;
}

export interface OwnEntryFormProps extends OwnEntryProps {
  onClose: () => void;
}
