import { useState } from 'react';
import { warehouseToValues, type WarehouseFormValues } from '@duncit/forms/schemas';

import { DuncitDialog } from '@/components/DuncitDialog';
import type { BrandWarehouse } from '@/hooks/useBrandWarehouses';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';
import { WarehouseForm } from './WarehouseForm';

interface Props {
  /** The pickup address being edited; null adds a new one. */
  warehouse: BrandWarehouse | null;
  busy: boolean;
  /** Resolves null once saved, or the server's reason for refusing it. */
  onSave: (values: WarehouseFormValues) => Promise<string | null>;
  onClose: () => void;
}

/**
 * Add or edit one pickup address. A refusal stays in the sheet; a save closes
 * it. Mounted only while open, so each opening starts from the saved values.
 */
export function WarehouseFormSheet({ warehouse, busy, onSave, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const [apiError, setApiError] = useState<string | null>(null);

  const submit = (values: WarehouseFormValues) => {
    setApiError(null);
    fireAndForget(
      onSave(values).then((refusal) => {
        if (refusal) setApiError(refusal);
        else onClose();
      }),
    );
  };

  return (
    <DuncitDialog
      open
      onClose={onClose}
      testID="warehouse-sheet"
      title={t(warehouse ? 'partners.warehouses.editTitle' : 'partners.warehouses.newTitle')}
      closeLabel={t('shell.common.close')}
      dismissOnBackdrop={!busy}
    >
      <WarehouseForm
        defaultValues={warehouseToValues(warehouse)}
        busy={busy}
        apiError={apiError}
        onSave={submit}
        onCancel={onClose}
      />
    </DuncitDialog>
  );
}
