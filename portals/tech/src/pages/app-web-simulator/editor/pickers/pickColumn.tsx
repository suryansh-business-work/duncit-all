import type { DuncitColumn, Translate } from '@duncit/table';
import { DuncitButton } from '@duncit/buttons';

interface PickOptions<T> {
  nameOf: (row: T) => string;
  onPick: (row: T) => void;
  /** Rows that are picked already cannot be picked again. */
  picked: readonly string[];
  busy: boolean;
}

/** The button at the end of each row that picks it. */
export function pickColumn<T extends { id: string }>(t: Translate, { nameOf, onPick, picked, busy }: PickOptions<T>): DuncitColumn<T> {
  return {
    field: 'actions',
    headerName: t('shell.common.actions'),
    type: 'actions',
    width: 130,
    cellRenderer: (row) => (
      <DuncitButton
        size="small"
        disabled={busy || picked.includes(row.id)}
        onClick={() => onPick(row)}
        aria-label={t('simulatorEditor.pick.addNamed', { vars: { name: nameOf(row) } })}
        data-testid={`simulator-pick-${row.id}`}
      >
        {t('simulatorEditor.pick.add')}
      </DuncitButton>
    ),
  };
}
