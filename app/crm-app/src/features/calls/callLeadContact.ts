import type { LeadKind } from '@/features/leads/leadKinds';
import {
  CrmAppCallEcommContactDocument,
  CrmAppCallHostContactDocument,
  CrmAppCallProspectContactDocument,
  CrmAppCallVenueContactDocument,
} from '@/graphql/call';
import { gqlRequest } from '@/services/graphql.client';

export interface ContactCall {
  kind: LeadKind;
  id: string;
  to: string;
  /** '' = the server's default provider. */
  providerId: string;
}

/**
 * Calls a lead contact through a comms provider, with the kind's own mutation —
 * the ones the portal's compose window runs; creator and community leads share
 * one that takes the kind. The server logs it on the lead's timeline either way.
 */
export async function callLeadContact(
  call: ContactCall,
): Promise<{ ok: boolean; message: string }> {
  const vars = {
    id: call.id,
    contact_number: call.to.trim(),
    provider_id: call.providerId || null,
  };
  switch (call.kind) {
    case 'VENUE_LEAD':
      return (await gqlRequest(CrmAppCallVenueContactDocument, vars)).callVenueLeadContact;
    case 'HOST_LEAD':
      return (await gqlRequest(CrmAppCallHostContactDocument, vars)).callHostLeadContact;
    case 'ECOMM_LEAD':
      return (await gqlRequest(CrmAppCallEcommContactDocument, vars)).callEcommLeadContact;
    default:
      return (
        await gqlRequest(CrmAppCallProspectContactDocument, { ...vars, entity_type: call.kind })
      ).callCrmLeadContact;
  }
}
