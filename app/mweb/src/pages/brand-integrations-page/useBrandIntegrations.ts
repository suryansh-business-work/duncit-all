import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { fireAndForget, logs } from '@duncit/logs';
import { toConnectionInput, type ConnectionFormValues, type IntegrationProvider } from '@duncit/forms/schemas';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import type { DeskNoticeValue } from '../brand-studio-shared/DeskNotice';
import {
  DELETE_PARTNER_INTEGRATION,
  MY_PARTNER_INTEGRATIONS,
  RECHECK_PARTNER_INTEGRATION,
  SAVE_PARTNER_INTEGRATION,
  type PartnerIntegration,
} from './queries';

export type ConnectionAction = 'recheck' | 'delete';

/**
 * The partner's connections: add or edit one (a refusal stays in the form;
 * `onSaved` gets the server's copy, for a caller that picks the new account),
 * recheck it with the provider, delete one no brand uses. Native twin:
 * hooks/useBrandIntegrations.
 */
export function useBrandIntegrations() {
  const { t } = useTranslation();
  const [notice, setNotice] = useState<DeskNoticeValue | null>(null);
  const [busy, setBusy] = useState<{ id: string; action: ConnectionAction } | null>(null);
  const [saving, setSaving] = useState(false);
  const result = useQuery(MY_PARTNER_INTEGRATIONS, { fetchPolicy: 'cache-and-network' });
  const [saveConnection] = useMutation(SAVE_PARTNER_INTEGRATION, { refetchQueries: [MY_PARTNER_INTEGRATIONS] });
  const [recheckConnection] = useMutation(RECHECK_PARTNER_INTEGRATION);
  const [deleteConnection] = useMutation(DELETE_PARTNER_INTEGRATION, { refetchQueries: [MY_PARTNER_INTEGRATIONS] });
  const connections: PartnerIntegration[] = result.data?.myPartnerIntegrations ?? [];

  const save = async (
    provider: IntegrationProvider,
    id: string | null,
    values: ConnectionFormValues,
    onSaved?: (saved: PartnerIntegration) => void,
  ) => {
    setSaving(true);
    try {
      const { data } = await saveConnection({ variables: { id, provider, input: toConnectionInput(provider, values) } });
      if (data) onSaved?.(data.savePartnerIntegration);
      setNotice({ tone: 'success', text: t('partners.integrations.saved') });
      return null;
    } catch (err) {
      return parseApiError(err, t('mweb.brandOrders.actionFailed'));
    } finally {
      setSaving(false);
    }
  };

  const act = async (id: string, action: ConnectionAction) => {
    setBusy({ id, action });
    setNotice(null);
    try {
      if (action === 'recheck') {
        await recheckConnection({ variables: { id } });
      } else {
        await deleteConnection({ variables: { id } });
        setNotice({ tone: 'success', text: t('partners.integrations.deleted') });
      }
    } catch (err) {
      setNotice({ tone: 'error', text: parseApiError(err, t('mweb.brandOrders.actionFailed')) });
    } finally {
      setBusy(null);
    }
  };

  const loadError = connections.length === 0 && result.error ? `${t('partners.integrations.loadFailed')} ${parseApiError(result.error, '')}`.trim() : null;
  return {
    connections,
    loading: result.loading && !result.data,
    error: loadError,
    notice,
    busy,
    saving,
    reload: () => fireAndForget(result.refetch(), logs.mWeb, 'BrandIntegrationsPage', 'reload'),
    save,
    recheck: (id: string) => act(id, 'recheck'),
    remove: (id: string) => act(id, 'delete'),
    clearNotice: () => setNotice(null),
  };
}
