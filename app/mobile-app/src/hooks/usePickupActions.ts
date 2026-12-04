import { useState } from 'react';
import { toSaveWarehouseVariables, type WarehouseFormValues } from '@duncit/forms/schemas';

import type { DeskNoticeValue } from '@/components/brand-studio/DeskNotice';
import { PickupOwnerKind } from '@/generated/graphql/graphql';
import {
  DeleteMyBrandWarehouseDocument,
  SaveMyBrandWarehouseDocument,
  SetDefaultMyBrandWarehouseDocument,
  SetMyBrandWarehouseActiveDocument,
} from '@/graphql/brand-warehouses';
import type { BrandWarehouse } from '@/hooks/useBrandWarehouses';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { toErrorMessage } from '@/utils/errors';

/** What the partner asked to do with a pickup address that needs a confirmation first. */
export interface PickupRemoval {
  warehouse: BrandWarehouse;
  action: 'delete' | 'disable';
}

/**
 * The actions on a brand's pickup addresses: add or edit one, make one primary,
 * switch one on or off, delete one. Disabling and deleting go through a
 * confirmation that first shows what still ships from the address (`removal`).
 * A refusal is shown in the server's words — it names the products to move.
 * Every change reloads the list. RN twin of the Partner app's usePickupActions.
 */
export function usePickupActions(brandId: string, reload: () => Promise<unknown>) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [removal, setRemoval] = useState<PickupRemoval | null>(null);
  const [notice, setNotice] = useState<DeskNoticeValue | null>(null);

  /** Runs one change and says how it went; resolves the server's refusal, or null. */
  const run = async (action: () => Promise<unknown>, done: string): Promise<string | null> => {
    setBusy(true);
    setNotice(null);
    try {
      await action();
      setNotice({ tone: 'success', text: done });
      await reload();
      return null;
    } catch (err) {
      return toErrorMessage(err, t('mweb.brandOrders.actionFailed'));
    } finally {
      setBusy(false);
    }
  };
  const report = async (refusal: Promise<string | null>) => {
    const text = await refusal;
    if (text) setNotice({ tone: 'error', text });
  };

  const setActive = (warehouse: BrandWarehouse, active: boolean) =>
    report(
      run(
        () =>
          graphqlRequest(
            SetMyBrandWarehouseActiveDocument,
            { brandId, id: warehouse.id, active },
            { auth: true },
          ),
        t(active ? 'partners.warehouses.enabledDone' : 'partners.warehouses.disabledDone', {
          vars: { name: warehouse.nickname },
        }),
      ),
    );

  return {
    busy,
    removal,
    notice,
    clearNotice: () => setNotice(null),
    /** Saves the form; resolves null once saved, or the refusal to show in the form. */
    save: (id: string | null, values: WarehouseFormValues) => {
      const variables = toSaveWarehouseVariables(brandId, id, values);
      return run(
        () =>
          graphqlRequest(
            SaveMyBrandWarehouseDocument,
            { ...variables, input: { ...variables.input, owner_kind: PickupOwnerKind.Brand } },
            { auth: true },
          ),
        t('partners.ecommBrandPage.warehouseSaved'),
      );
    },
    makeDefault: (warehouse: BrandWarehouse) =>
      report(
        run(
          () =>
            graphqlRequest(
              SetDefaultMyBrandWarehouseDocument,
              { brandId, id: warehouse.id },
              { auth: true },
            ),
          t('partners.warehouses.madePrimary', { vars: { name: warehouse.nickname } }),
        ),
      ),
    /** Switching on is immediate; switching off asks first, with the products that would be stranded. */
    toggleActive: (warehouse: BrandWarehouse, active: boolean) => {
      if (active) return setActive(warehouse, true);
      setRemoval({ warehouse, action: 'disable' });
      return Promise.resolve();
    },
    askDelete: (warehouse: BrandWarehouse) => setRemoval({ warehouse, action: 'delete' }),
    cancelRemoval: () => setRemoval(null),
    confirmRemoval: async (target: PickupRemoval) => {
      const { warehouse, action } = target;
      if (action === 'disable') await setActive(warehouse, false);
      else {
        await report(
          run(
            () =>
              graphqlRequest(
                DeleteMyBrandWarehouseDocument,
                { brandId, id: warehouse.id },
                { auth: true },
              ),
            t('partners.ecommBrandPage.warehouseDeleted'),
          ),
        );
      }
      setRemoval(null);
    },
  };
}
