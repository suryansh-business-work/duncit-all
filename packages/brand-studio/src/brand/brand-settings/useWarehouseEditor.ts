import { useMemo, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { parseApiError } from '@duncit/utils';
import { toSaveWarehouseVariables, warehouseToValues, type WarehouseFormValues } from './warehouse-form';
import { SAVE_MY_WAREHOUSE, type BrandWarehouse } from './warehouse.queries';

/** The pickup address in the form: an existing one, or `new`. */
export type EditingWarehouse = BrandWarehouse | 'new' | null;

/**
 * Adding and editing one of a brand's pickup addresses: which one the form is
 * on, its starting values, and the save. A refusal stays in `apiError` with the
 * form open; `onSaved` runs once the server has taken it and the form is closed.
 */
export function useWarehouseEditor(brandId: string, onSaved: () => Promise<unknown>) {
  const [saveWarehouse, saveState] = useMutation(SAVE_MY_WAREHOUSE);
  const [editing, setEditing] = useState<EditingWarehouse>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const warehouse = editing && editing !== 'new' ? editing : null;
  const defaultValues = useMemo(() => warehouseToValues(warehouse), [warehouse]);

  const open = (next: BrandWarehouse | 'new') => {
    setApiError(null);
    setEditing(next);
  };
  const close = () => {
    setEditing(null);
    setApiError(null);
  };
  const save = async (values: WarehouseFormValues) => {
    setApiError(null);
    try {
      await saveWarehouse({ variables: toSaveWarehouseVariables(brandId, warehouse?.id ?? null, values) });
      close();
      await onSaved();
    } catch (error) {
      setApiError(parseApiError(error));
    }
  };

  return { editing, warehouse, defaultValues, apiError, saving: saveState.loading, open, close, save };
}
