import { useEffect } from 'react';
import { useQuery } from '@apollo/client/react';
import { logs } from '@duncit/logs';
import { waGroupsEngineReady } from '@duncit/utils';
import { WA_ENGINES, type WaEnginesData } from '../../../../components/wa-shared/waAccounts.gql';

/**
 * True when an account can be linked on the engine that creates WhatsApp groups (Baileys). Unread,
 * or not run on this stack, the choice is simply not offered: linking on the default engine works.
 */
export function useGroupsEngine(): boolean {
  const { data, error } = useQuery<WaEnginesData>(WA_ENGINES);
  useEffect(() => {
    if (error) logs.portal.crm.warn('WhatsAppAccounts', 'engines', { error });
  }, [error]);
  return waGroupsEngineReady(data?.waEngines);
}
