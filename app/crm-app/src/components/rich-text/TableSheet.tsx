import { ActionSheet, type SheetAction } from '@/components/ActionSheet';
import { useTranslation } from '@/hooks/useTranslation';
import type { TableAction } from './editorProtocol';

interface Props {
  open: boolean;
  /** The caret is in a table: every action but Insert needs one. */
  inTable: boolean;
  onAction: (action: TableAction) => void;
  onClose: () => void;
}

/** The portal editor's Table menu as a sheet. */
export function TableSheet({ open, inTable, onAction, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const action = (key: TableAction, label: string, icon: SheetAction['icon']): SheetAction => ({
    key,
    label,
    icon,
    disabled: key !== 'insert' && !inTable,
    destructive: key === 'remove',
    onPress: () => onAction(key),
  });
  return (
    <ActionSheet
      open={open}
      title={t('shell.richText.table')}
      actions={[
        action('insert', t('shell.richText.tableInsert'), 'table-chart'),
        action('addRowBefore', t('shell.richText.tableAddRowBefore'), 'arrow-upward'),
        action('addRowAfter', t('shell.richText.tableAddRowAfter'), 'arrow-downward'),
        action('deleteRow', t('shell.richText.tableDeleteRow'), 'table-rows'),
        action('addColumnBefore', t('shell.richText.tableAddColumnBefore'), 'arrow-back'),
        action('addColumnAfter', t('shell.richText.tableAddColumnAfter'), 'arrow-forward'),
        action('deleteColumn', t('shell.richText.tableDeleteColumn'), 'view-column'),
        action('toggleHeaderRow', t('shell.richText.tableToggleHeaderRow'), 'table-view'),
        action('mergeOrSplit', t('shell.richText.tableMergeOrSplit'), 'call-merge'),
        action('remove', t('shell.richText.tableDelete'), 'delete-outline'),
      ]}
      onClose={onClose}
      testID="rich-text-table-sheet"
    />
  );
}
