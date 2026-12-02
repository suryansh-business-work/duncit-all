import { useQuery } from '@apollo/client/react';
import { crmProviderSupportsHold, type CrmCallProvider } from '@duncit/utils';
import { CRM_CALL_SETUP, type CallSetup } from '../../api/call.gql';

/** Whether the live call's carrier (else the default one) can mute and hold. */
export function useHoldSupported(provider: CrmCallProvider | null): boolean {
  const { data } = useQuery<{ crmCallSetup: CallSetup }>(CRM_CALL_SETUP, { fetchPolicy: 'cache-first' });
  const setup = data?.crmCallSetup;
  return crmProviderSupportsHold(setup, provider ?? setup?.provider);
}
