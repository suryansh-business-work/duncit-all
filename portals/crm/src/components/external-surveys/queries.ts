import { gql } from '@apollo/client';
import type { ExternalSurveyAnswerItem, ExternalSurveyResponse } from '@duncit/gql-types';

/** One question and its answer, as the External Surveys list reads it. */
export type ExternalSurveyRecordItem = Pick<ExternalSurveyAnswerItem, 'qid' | 'title' | 'type' | 'answer'>;

/** One verified response, as the CRM lead tab and the Admin user page read it. */
export type ExternalSurveyRecord = Pick<
  ExternalSurveyResponse,
  | 'id'
  | 'survey_title'
  | 'audience'
  | 'name'
  | 'email'
  | 'email_verified'
  | 'completed_at'
  | 'created_at'
  | 'duration_seconds'
  | 'answered_count'
  | 'question_count'
> & { items: ExternalSurveyRecordItem[] };

/** The fields every External Surveys list asks for — the CRM lead tab and the Admin user page alike. */
export const EXTERNAL_SURVEY_RECORD_FIELDS = gql`
  fragment ExternalSurveyRecordFields on ExternalSurveyResponse {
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
    items {
      qid
      title
      type
      answer
    }
  }
`;

export interface CrmLeadExternalSurveysResult {
  crmLeadExternalSurveys: ExternalSurveyRecord[];
}

/** A lead's verified external survey answers, newest first — the same query the CRM app sends. */
export const CRM_LEAD_EXTERNAL_SURVEYS = gql`
  query CrmLeadExternalSurveys($entity_type: CrmEntityType!, $lead_id: ID!) {
    crmLeadExternalSurveys(entity_type: $entity_type, lead_id: $lead_id) {
      ...ExternalSurveyRecordFields
    }
  }
  ${EXTERNAL_SURVEY_RECORD_FIELDS}
`;
