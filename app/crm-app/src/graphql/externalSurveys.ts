import { gql } from '@/generated/graphql';

/**
 * The lead page's External Surveys tab: the verified answers given on Duncit
 * surveys with an email of the lead, newest first — the same query the CRM
 * portal's tab sends.
 */
export const CrmAppLeadExternalSurveysDocument = gql(`
  query CrmAppLeadExternalSurveys($entity_type: CrmEntityType!, $lead_id: ID!) {
    crmLeadExternalSurveys(entity_type: $entity_type, lead_id: $lead_id) {
      id
      survey_title
      audience
      name
      email
      email_verified
      completed_at
      created_at
      duration_seconds
      answered_count
      question_count
      items { qid title type answer }
    }
  }
`);
