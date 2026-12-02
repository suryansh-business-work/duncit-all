import { gql } from '@/generated/graphql';

/**
 * The CRM call line's carrier settings (Twilio and Vobiz), edited from the app
 * with the Tech portal's own operations: the same TWILIO / VOBIZ environment
 * entry, the same server-side checks (SUPER_ADMIN / TECH_MANAGER, and this
 * session unlocked with the root admin's emailed code), the same registry
 * validation.
 */

export const CrmAppEnvAccessStatusDocument = gql(`
  query CrmAppEnvAccessStatus {
    envAccessStatus { unlocked expires_at sent_to }
  }
`);

export const CrmAppRequestEnvAccessCodeDocument = gql(`
  mutation CrmAppRequestEnvAccessCode {
    requestEnvAccessCode { challenge_id expires_at resend_after_seconds sent_to }
  }
`);

export const CrmAppVerifyEnvAccessCodeDocument = gql(`
  mutation CrmAppVerifyEnvAccessCode($challengeId: ID!, $code: String!) {
    verifyEnvAccessCode(challengeId: $challengeId, code: $code) { unlocked expires_at sent_to }
  }
`);

export const CrmAppCarrierEntriesDocument = gql(`
  query CrmAppCarrierEntries($category: EnvCategory!) {
    envEntries(filter: { category: $category }) {
      id
      name
      is_default
      is_active
      config { key value }
      secrets { key present }
      last_test_ok
    }
  }
`);

export const CrmAppCreateCarrierEntryDocument = gql(`
  mutation CrmAppCreateCarrierEntry($input: CreateEnvEntryInput!) {
    createEnvEntry(input: $input) { id }
  }
`);

export const CrmAppUpdateCarrierEntryDocument = gql(`
  mutation CrmAppUpdateCarrierEntry($id: ID!, $input: UpdateEnvEntryInput!) {
    updateEnvEntry(id: $id, input: $input) { id }
  }
`);

export const CrmAppTestCarrierEntryDocument = gql(`
  mutation CrmAppTestCarrierEntry($id: ID!) {
    testEnvEntry(id: $id) { ok message }
  }
`);
