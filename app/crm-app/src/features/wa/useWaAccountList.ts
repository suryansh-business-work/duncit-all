import { CrmAppWhatsappAccountsDocument } from '@/graphql/whatsappGenerator';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import type { WaAccount } from './types';

const AS_KNOWN = { refresh: false };
const NONE: readonly WaAccount[] = [];

/** The linked accounts as last known, for a picker or a label; the gateway is not asked. */
export function useWaAccountList(): readonly WaAccount[] {
  const { data } = useGqlQuery(CrmAppWhatsappAccountsDocument, AS_KNOWN);
  return data?.waAccounts ?? NONE;
}
