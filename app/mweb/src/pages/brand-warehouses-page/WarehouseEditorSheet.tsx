import { WarehouseForm, type useWarehouseEditor } from '@duncit/brand-studio';
import ResponsiveDialog from '../../components/ResponsiveDialog';
import { useTranslation } from '../../i18n/useTranslation';

/** The New / Edit pickup address sheet. Native twin: brand-warehouses/WarehouseFormSheet. */
export default function WarehouseEditorSheet({ editor }: Readonly<{ editor: ReturnType<typeof useWarehouseEditor> }>) {
  const { t } = useTranslation();
  return (
    <ResponsiveDialog
      open={editor.editing !== null}
      onClose={editor.saving ? () => undefined : editor.close}
      title={t(editor.warehouse ? 'partners.warehouses.editTitle' : 'partners.warehouses.newTitle')}
      testId="warehouse-sheet"
    >
      <WarehouseForm
        key={editor.warehouse?.id ?? 'new'}
        defaultValues={editor.defaultValues}
        busy={editor.saving}
        apiError={editor.apiError}
        onSave={editor.save}
        onCancel={editor.close}
      />
    </ResponsiveDialog>
  );
}
