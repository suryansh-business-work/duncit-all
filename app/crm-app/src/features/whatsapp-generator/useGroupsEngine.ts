import { useEffect } from 'react';
import { waGroupsEngineReady } from '@duncit/utils';
import { logs } from '@duncit/logs';

import { CrmAppWhatsappEnginesDocument } from '@/graphql/whatsappGenerator';
import { useGqlQuery } from '@/hooks/useGqlQuery';

const NO_VARS = {};

/**
 * True when an account can be linked on the engine that creates WhatsApp groups (Baileys) — the
 * portal's useGroupsEngine. Unread, or not run on this stack, the choice is simply not offered.
 */
export function useGroupsEngine(): boolean {
  const { data, error } = useGqlQuery(CrmAppWhatsappEnginesDocument, NO_VARS);
  useEffect(() => {
    if (error) logs.crmApp.warn('crm-app/WhatsAppAccounts', 'engines', { error });
  }, [error]);
  return waGroupsEngineReady(data?.waEngines);
}
