/** An entry of the venue's own: its value and rules — the shared ones (@duncit/forms/schemas). */
export { NO_OWN_OPTION_CAP, makeOwnEntrySchema, type OwnEntryValues } from '@duncit/forms/schemas';

export interface OwnEntryProps {
  /** The list's name, read out on the button and the input. */
  groupLabel: string;
  maxLength: number;
  /** `optionKey` of every entry already chosen in this list. */
  taken: ReadonlySet<string>;
  /** The owner's search — a search that found nothing can be added as typed. */
  initial: string;
  onAdd: (entry: string) => void;
  testId: string;
}
