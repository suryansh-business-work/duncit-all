import type { ReactNode } from 'react';
import type { AutomationFlowRow as AutomationFlow } from '../src/types';

/** The table mock with the flows list's own column builders: a plain date column and row actions as buttons. */
export { DuncitTable, clientTableFetch } from './table-mock';

interface ActionOptions {
  onEdit: (row: AutomationFlow) => void;
  onDelete: (row: AutomationFlow) => void;
  renderExtra: (row: AutomationFlow) => ReactNode;
  edit: { ariaLabel: (row: AutomationFlow) => string };
}

export const dateColumn = (options: object) => options;

export const actionsColumn = ({ onEdit, onDelete, renderExtra, edit }: ActionOptions) => ({
  field: 'actions',
  cellRenderer: (row: AutomationFlow): ReactNode => (
    <>
      <button type="button" aria-label={edit.ariaLabel(row)} data-testid={`open-${row.id}`} onClick={(event) => { event.stopPropagation(); onEdit(row); }} />
      <button type="button" data-testid={`delete-${row.id}`} onClick={(event) => { event.stopPropagation(); onDelete(row); }} />
      {renderExtra(row)}
    </>
  ),
});
