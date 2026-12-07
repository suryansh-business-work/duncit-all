import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  ExternalSurvey,
  ExternalSurveyInsights,
  ExternalSurveyQuestion,
  ExternalSurveyResponse,
  ExternalSurveyStatus,
  MutationCreateExternalSurveyArgs,
  MutationDeleteExternalSurveyArgs,
  MutationDeleteExternalSurveyResponseArgs,
  MutationDuplicateExternalSurveyArgs,
  MutationSetExternalSurveyStatusArgs,
  MutationUpdateExternalSurveyArgs,
  QueryExternalSurveyArgs,
  QueryExternalSurveyInsightsArgs,
  QueryExternalSurveyResponseArgs,
  QuerySurveyDashboardArgs,
  SurveyDashboard,
  SurveyLog,
} from '@duncit/gql-types';

/** One row of the External Surveys list: the list columns and what the row menu needs. */
export type ExternalSurveyRow = Pick<
  ExternalSurvey,
  'id' | 'code' | 'url' | 'title' | 'audience' | 'mode' | 'status' | 'views' | 'question_count' | 'updated_at'
>;

export type BuilderQuestion = Omit<ExternalSurveyQuestion, '__typename' | 'options'> & {
  options: { oid: string; label: string; image_url?: string | null }[];
};

/** The whole survey as the builder edits it. */
export type ExternalSurveyDetail = Omit<
  ExternalSurvey,
  '__typename' | 'questions' | 'created_by' | 'updated_by' | 'created_at' | 'published_at' | 'views' | 'question_count'
> & { questions: BuilderQuestion[] };

export type ExternalSurveyResponseRow = Omit<ExternalSurveyResponse, '__typename' | 'items' | 'survey_title' | 'survey_code'>;
export type ExternalSurveyResponseDetail = Omit<ExternalSurveyResponse, '__typename'>;
export type SurveyLogRow = Omit<SurveyLog, '__typename'>;

const ROW_FIELDS = 'id code url title audience mode status views question_count updated_at';

export const EXTERNAL_SURVEYS_TABLE = gql`
  query ExternalSurveysTable($query: TableQueryInput) {
    externalSurveysTable(query: $query) {
      total
      rows { ${ROW_FIELDS} }
    }
  }
`;

const DETAIL_FIELDS = `
  id code url path title description audience mode status cover_image_url
  thank_you_title thank_you_message cta_label cta_url show_progress close_at response_limit updated_at
  questions {
    qid type title description required image_url placeholder min_value max_value scale_max
    options { oid label image_url }
  }
`;

export const EXTERNAL_SURVEY: TypedDocumentNode<{ externalSurvey: ExternalSurveyDetail | null }, QueryExternalSurveyArgs> = gql`
  query ExternalSurvey($id: ID!) {
    externalSurvey(id: $id) { ${DETAIL_FIELDS} }
  }
`;

export const CREATE_EXTERNAL_SURVEY: TypedDocumentNode<{ createExternalSurvey: ExternalSurveyDetail }, MutationCreateExternalSurveyArgs> = gql`
  mutation CreateExternalSurvey($input: ExternalSurveyInput!) {
    createExternalSurvey(input: $input) { ${DETAIL_FIELDS} }
  }
`;

export const UPDATE_EXTERNAL_SURVEY: TypedDocumentNode<{ updateExternalSurvey: ExternalSurveyDetail }, MutationUpdateExternalSurveyArgs> = gql`
  mutation UpdateExternalSurvey($id: ID!, $input: ExternalSurveyInput!) {
    updateExternalSurvey(id: $id, input: $input) { ${DETAIL_FIELDS} }
  }
`;

export const SET_EXTERNAL_SURVEY_STATUS: TypedDocumentNode<
  { setExternalSurveyStatus: { id: string; status: ExternalSurveyStatus } },
  MutationSetExternalSurveyStatusArgs
> = gql`
  mutation SetExternalSurveyStatus($id: ID!, $status: ExternalSurveyStatus!) {
    setExternalSurveyStatus(id: $id, status: $status) { id status }
  }
`;

export const DUPLICATE_EXTERNAL_SURVEY: TypedDocumentNode<{ duplicateExternalSurvey: { id: string } }, MutationDuplicateExternalSurveyArgs> = gql`
  mutation DuplicateExternalSurvey($id: ID!, $title: String) {
    duplicateExternalSurvey(id: $id, title: $title) { id }
  }
`;

export const DELETE_EXTERNAL_SURVEY: TypedDocumentNode<{ deleteExternalSurvey: boolean }, MutationDeleteExternalSurveyArgs> = gql`
  mutation DeleteExternalSurvey($id: ID!) {
    deleteExternalSurvey(id: $id)
  }
`;

const RESPONSE_FIELDS = `
  id survey_id audience mode status progress answered_count question_count name email email_verified verified_at
  started_at completed_at duration_seconds matched_user_id created_at
  matched_leads { entity_type lead_id name }
  tracking { utm_source utm_medium utm_campaign utm_content referrer device locale }
`;

export const EXTERNAL_SURVEY_RESPONSES_TABLE = gql`
  query ExternalSurveyResponsesTable($survey_id: ID!, $query: TableQueryInput) {
    externalSurveyResponsesTable(survey_id: $survey_id, query: $query) {
      total
      rows { ${RESPONSE_FIELDS} }
    }
  }
`;

export const EXTERNAL_SURVEY_RESPONSE: TypedDocumentNode<
  { externalSurveyResponse: ExternalSurveyResponseDetail | null },
  QueryExternalSurveyResponseArgs
> = gql`
  query ExternalSurveyResponse($id: ID!) {
    externalSurveyResponse(id: $id) {
      ${RESPONSE_FIELDS}
      survey_title survey_code
      items { qid title type answer }
    }
  }
`;

export const DELETE_EXTERNAL_SURVEY_RESPONSE: TypedDocumentNode<
  { deleteExternalSurveyResponse: boolean },
  MutationDeleteExternalSurveyResponseArgs
> = gql`
  mutation DeleteExternalSurveyResponse($id: ID!) {
    deleteExternalSurveyResponse(id: $id)
  }
`;

export type InsightsData = Omit<ExternalSurveyInsights, '__typename'>;

export const EXTERNAL_SURVEY_INSIGHTS: TypedDocumentNode<
  { externalSurveyInsights: InsightsData; externalSurvey: SurveyHead | null },
  QueryExternalSurveyInsightsArgs
> = gql`
  query ExternalSurveyInsights($id: ID!, $days: Int) {
    externalSurvey(id: $id) { id title url status }
    externalSurveyInsights(id: $id, days: $days) {
      survey_id views starts completions verified in_progress start_rate completion_rate verify_rate
      avg_duration_seconds stopped_before_first
      daily { date count }
      questions {
        qid title type answered stopped_after average samples
        options { id label count }
        nps { score promoters passives detractors }
      }
    }
  }
`;

export type DashboardData = Omit<SurveyDashboard, '__typename'>;

export const SURVEY_DASHBOARD: TypedDocumentNode<{ surveyDashboard: DashboardData }, QuerySurveyDashboardArgs> = gql`
  query SurveyDashboard($days: Int) {
    surveyDashboard(days: $days) {
      days
      external { surveys published drafts closed views starts completions verified completion_rate avg_duration_seconds }
      internal {
        responses app_responses lead_responses
        by_kind { key count }
        lead_by_source { key count }
      }
      daily { date external internal }
      by_audience { key count }
      by_device { key count }
      by_source { key count }
      top_surveys { id title audience mode status views completions }
    }
  }
`;

export const SURVEY_LOGS_TABLE = gql`
  query SurveyLogsTable($channel: SurveyLogChannel!, $query: TableQueryInput) {
    surveyLogsTable(channel: $channel, query: $query) {
      total
      rows {
        id channel event source survey_id survey_title audience response_id respondent_name respondent_email
        user_id lead_entity lead_id actor_id detail created_at
      }
    }
  }
`;

export type SurveyHead = Pick<ExternalSurvey, 'id' | 'title' | 'url' | 'status'>;

/** The heading of a survey's Responses page. */
export const EXTERNAL_SURVEY_HEAD: TypedDocumentNode<{ externalSurvey: SurveyHead | null }, QueryExternalSurveyArgs> = gql`
  query ExternalSurveyHead($id: ID!) {
    externalSurvey(id: $id) { id title url status }
  }
`;
