import type { LeadKind } from '@/features/leads/leadKinds';
import { LEAD_LIST_KINDS, type LeadListRow as Row } from '@/features/leads-list/listKinds';
import { LeadListDeleteDialog } from './LeadListDeleteDialog';
import { LeadListRowActions } from './LeadListRowActions';
import { LeadQualitySheet } from './LeadQualitySheet';
import type { useLeadListNavigation } from './useLeadListNavigation';

/** What is open for one lead: its actions, its score's quick view, or the delete confirm. */
export type RowSheet = { name: 'actions' | 'quality' | 'delete'; row: Row } | null;

interface Props {
  kind: LeadKind;
  sheet: RowSheet;
  go: ReturnType<typeof useLeadListNavigation>;
  onSheet: (sheet: RowSheet) => void;
  /** Starts selecting with this lead ticked. */
  onSelect: (row: Row) => void;
  onDeleted: (message: string) => void;
}

/** One lead's sheets over the list: its actions, the quality quick view and the delete confirm. */
export function LeadListRowSheets({
  kind,
  sheet,
  go,
  onSheet,
  onSelect,
  onDeleted,
}: Readonly<Props>) {
  const rowOf = (name: 'actions' | 'quality' | 'delete') =>
    sheet?.name === name ? sheet.row : null;
  const close = () => onSheet(null);
  return (
    <>
      <LeadListRowActions
        row={rowOf('actions')}
        onOpen={go.open}
        onEdit={go.edit}
        onLogNote={go.logNote}
        onFollowUp={go.followUp}
        onSelect={onSelect}
        onDelete={(row) => onSheet({ name: 'delete', row })}
        onClose={close}
      />
      <LeadQualitySheet
        kind={kind}
        row={rowOf('quality')}
        onOpenFull={go.openQuality}
        onClose={close}
      />
      <LeadListDeleteDialog
        definition={LEAD_LIST_KINDS[kind]}
        row={rowOf('delete')}
        onClose={close}
        onDeleted={(message) => {
          close();
          onDeleted(message);
        }}
      />
    </>
  );
}
