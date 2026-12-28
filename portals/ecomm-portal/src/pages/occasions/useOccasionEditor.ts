import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { useTranslation } from '@duncit/shell';
import { useConfirmDelete } from '../../components/useConfirmDelete';
import type { Editing } from '../../components/useListEditor';
import { runAction } from '../../lib/actions';
import { SAVE_OCCASIONS, STORE_OCCASIONS, type StoreOccasion } from '../../queries/occasions';

/** An occasion as the list knows it: its slug is its id. */
export type OccasionRow = StoreOccasion & { id: string };

/** Higher wins where two windows overlap, so the first row carries the highest number. */
const toInput = (rows: readonly OccasionRow[]) => rows.map(({ id: _id, ...occasion }, index) => ({ ...occasion, sort_order: rows.length - index }));

/**
 * The hand-ordered list page's editor over a list the server keeps whole:
 * every save, removal and move sends all the occasions. The Marketing portal
 * edits the same list, so each write starts from the rows on screen.
 */
export function useOccasionEditor(rows: readonly OccasionRow[]) {
  const { t } = useTranslation();
  const confirmDelete = useConfirmDelete();
  const [editing, setEditing] = useState<Editing<OccasionRow>>(null);
  const [saveAll, { loading }] = useMutation(SAVE_OCCASIONS, { refetchQueries: [STORE_OCCASIONS], awaitRefetchQueries: true });
  const save = (next: readonly OccasionRow[], done: string) => runAction(() => saveAll({ variables: { input: toInput(next) } }), done);

  const submit = async (input: Record<string, unknown>) => {
    const edited = input as unknown as OccasionRow;
    const next = editing === 'new' ? [edited, ...rows] : rows.map((row) => (row.id === edited.id ? edited : row));
    if (await save(next, t('ecommPortal.common.saved'))) setEditing(null);
  };

  const onDelete = async (occasion: OccasionRow, name: string) => {
    if (!(await confirmDelete(name))) return;
    await save(
      rows.filter((row) => row.id !== occasion.id),
      t('shell.common.deleted'),
    );
  };

  const onReorder = async (ids: string[]) => {
    await save(
      [...rows].sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)),
      t('ecommPortal.list.reordered'),
    );
  };

  return { editing, setEditing, submit, onDelete, onReorder, saving: loading, busy: loading };
}
