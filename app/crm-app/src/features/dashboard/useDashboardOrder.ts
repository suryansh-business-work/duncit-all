import { useMemo, useState } from 'react';
import {
  CRM_DASHBOARD_ID,
  compareDashboardSlots,
  crmDashboardDefaults,
  resolveDashboardLayout,
  swapDashboardSlots,
  type DashboardLayoutSlot,
} from '@duncit/utils';

import {
  CrmAppDashboardLayoutDocument,
  CrmAppResetDashboardLayoutDocument,
  CrmAppSaveDashboardLayoutDocument,
} from '@/graphql/dashboard';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { errorMessage } from '@/utils/errors';

type SavedItem = { widget_id: string; x: number; y: number; w: number; h: number };

const DEFAULTS = crmDashboardDefaults();

const fromSaved = ({ widget_id, x, y, w, h }: SavedItem): DashboardLayoutSlot => ({
  id: widget_id,
  x,
  y,
  w,
  h,
});
const toSaved = ({ id, ...slot }: DashboardLayoutSlot): SavedItem => ({ widget_id: id, ...slot });

/**
 * The order the dashboard's sections stand in: the person's saved arrangement,
 * the one the portal's dashboard uses too, read top to bottom. Moving a section
 * is kept aside until Save; Reset brings the default back on both. The CRM
 * Dashboard's by default; another dashboard passes its id and default slots
 * (keep the defaults a module constant, they are a memo input).
 */
export function useDashboardOrder(
  dashboardId: string = CRM_DASHBOARD_ID,
  defaults: readonly DashboardLayoutSlot[] = DEFAULTS,
) {
  const { t } = useTranslation();
  const variables = useMemo(() => ({ dashboard_id: dashboardId }), [dashboardId]);
  const query = useGqlQuery(CrmAppDashboardLayoutDocument, variables);
  /** What this screen last saved or reset, over what was read. */
  const [stored, setStored] = useState<{ items: DashboardLayoutSlot[] } | null>(null);
  const [draft, setDraft] = useState<DashboardLayoutSlot[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const layout = useMemo(() => {
    const read = query.data?.myDashboardLayout?.items.map(fromSaved) ?? null;
    return resolveDashboardLayout(defaults, stored?.items ?? read);
  }, [query.data, stored, defaults]);
  const shown = draft ?? layout;
  const order = useMemo(
    () => [...shown].sort(compareDashboardSlots).map((item) => item.id),
    [shown],
  );

  const run = async (failed: string, work: () => Promise<DashboardLayoutSlot[]>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      setStored({ items: await work() });
      setDraft(null);
    } catch (err) {
      setError(errorMessage(err, failed));
    } finally {
      setBusy(false);
    }
  };

  return {
    order,
    editing: draft !== null,
    dirty: draft !== null && draft !== layout,
    busy,
    error: error ?? (query.error ? t('shell.dashboard.loadFailed') : null),
    startEditing: () => {
      setError(null);
      setDraft(layout);
    },
    cancelEditing: () => {
      setError(null);
      setDraft(null);
    },
    move: (id: string, step: 1 | -1) =>
      setDraft((current) => swapDashboardSlots(current ?? layout, id, step)),
    save: () =>
      run(t('shell.dashboard.saveFailed'), async () => {
        const { saveDashboardLayout } = await gqlRequest(CrmAppSaveDashboardLayoutDocument, {
          ...variables,
          items: shown.map(toSaved),
        });
        return saveDashboardLayout.items.map(fromSaved);
      }),
    reset: () =>
      run(t('shell.dashboard.resetFailed'), async () => {
        await gqlRequest(CrmAppResetDashboardLayoutDocument, variables);
        return [...defaults];
      }),
  };
}

export type DashboardOrder = ReturnType<typeof useDashboardOrder>;
