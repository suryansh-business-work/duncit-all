import { useCallback, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';
import {
  toConnectionInput,
  type ConnectionFormValues,
  type IntegrationProvider,
} from '@duncit/forms/schemas';

import type { DeskNoticeValue } from '@/components/brand-studio/DeskNotice';
import { BrandIntegrationProvider } from '@/generated/graphql/graphql';
import {
  DeletePartnerIntegrationDocument,
  MyPartnerIntegrationsDocument,
  RecheckPartnerIntegrationDocument,
  SavePartnerIntegrationDocument,
} from '@/graphql/brand-integrations';
import { useReloadableQuery } from '@/hooks/useReloadableQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { toErrorMessage } from '@/utils/errors';
import { fireAndForget } from '@/utils/fire-and-forget';

export type PartnerIntegration = ResultOf<
  typeof MyPartnerIntegrationsDocument
>['myPartnerIntegrations'][number];
export type ConnectionAction = 'recheck' | 'delete';

/** The shared schema's provider names as the generated GraphQL enum. */
export const PROVIDER_ENUM: Readonly<Record<IntegrationProvider, BrandIntegrationProvider>> = {
  SHIPROCKET: BrandIntegrationProvider.Shiprocket,
  RAZORPAY: BrandIntegrationProvider.Razorpay,
};

/**
 * Brand Studio → Integrations: the partner's saved Razorpay and ShipRocket
 * accounts and what can be done with each. Only the public half of a
 * credential is ever read back; what is typed is sent once and never kept or
 * logged here. RN twin of the Partner app's IntegrationsPage + ConnectionRow +
 * ConnectionDialog.
 */
export function useBrandIntegrations() {
  const { t } = useTranslation();
  const [connections, setConnections] = useState<PartnerIntegration[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<DeskNoticeValue | null>(null);
  const [busy, setBusy] = useState<{ id: string; action: ConnectionAction } | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const data = await graphqlRequest(MyPartnerIntegrationsDocument, undefined, { auth: true });
    setConnections(data.myPartnerIntegrations);
    setError(null);
  }, []);
  const { isLoading, refetch } = useReloadableQuery(load, {
    onError: (err) =>
      setError(`${t('partners.integrations.loadFailed')} ${toErrorMessage(err, '')}`.trim()),
  });

  const upsert = (next: PartnerIntegration) =>
    setConnections((list) =>
      list.some((item) => item.id === next.id)
        ? list.map((item) => (item.id === next.id ? next : item))
        : [...list, next],
    );

  /**
   * Saves (and vendor-checks) one connection. Resolves null once saved, or the
   * reason the server refused the save — which stays in the form. `onSaved`
   * gets the server's copy, for a caller that picks the account just added.
   */
  const save = async (
    provider: IntegrationProvider,
    id: string | null,
    values: ConnectionFormValues,
    onSaved?: (saved: PartnerIntegration) => void,
  ) => {
    setSaving(true);
    try {
      const data = await graphqlRequest(
        SavePartnerIntegrationDocument,
        { id, provider: PROVIDER_ENUM[provider], input: toConnectionInput(provider, values) },
        { auth: true },
      );
      upsert(data.savePartnerIntegration);
      onSaved?.(data.savePartnerIntegration);
      setNotice({ tone: 'success', text: t('partners.integrations.saved') });
      return null;
    } catch (err) {
      return toErrorMessage(err, t('mweb.brandOrders.actionFailed'));
    } finally {
      setSaving(false);
    }
  };

  const act = async (id: string, action: ConnectionAction) => {
    setBusy({ id, action });
    setNotice(null);
    try {
      if (action === 'recheck') {
        const data = await graphqlRequest(
          RecheckPartnerIntegrationDocument,
          { id },
          { auth: true },
        );
        upsert(data.recheckPartnerIntegration);
      } else {
        await graphqlRequest(DeletePartnerIntegrationDocument, { id }, { auth: true });
        setConnections((list) => list.filter((item) => item.id !== id));
        setNotice({ tone: 'success', text: t('partners.integrations.deleted') });
      }
    } catch (err) {
      setNotice({ tone: 'error', text: toErrorMessage(err, t('mweb.brandOrders.actionFailed')) });
    } finally {
      setBusy(null);
    }
  };

  return {
    connections,
    isLoading,
    error,
    notice,
    busy,
    saving,
    reload: () => {
      // A failed reload lands in `error` through onError; this only hands the promise off.
      setError(null);
      fireAndForget(refetch());
    },
    save,
    recheck: (id: string) => act(id, 'recheck'),
    remove: (id: string) => act(id, 'delete'),
    clearNotice: () => setNotice(null),
  };
}
