import { gql } from '@apollo/client';

export type ManualTaskAction = 'ADD_TO_HIGHLIGHT' | 'CREATE_HIGHLIGHT' | 'CHANGE_HIGHLIGHT_COVER' | 'OTHER';
export type ManualTaskStatus = 'OPEN' | 'DONE' | 'SKIPPED';

/** A job done by hand in the Instagram app (bounds in manual-task.types). */
export interface SocialManualTask {
  id: string;
  account_id: string;
  account_name: string;
  action: ManualTaskAction;
  highlight: string;
  permalink: string;
  instructions: string;
  status: ManualTaskStatus;
  created_by_name: string;
  created_at: string | null;
  closed_by_name: string;
  closed_at: string | null;
  note: string;
}

export interface SocialManualTaskInput {
  account_id: string;
  action: ManualTaskAction;
  highlight: string;
  permalink: string;
  instructions: string;
}

const TASK_FIELDS = gql`
  fragment SocialManualTaskFields on SocialManualTask {
    id
    account_id
    account_name
    action
    highlight
    permalink
    instructions
    status
    created_by_name
    created_at
    closed_by_name
    closed_at
    note
  }
`;

export const SOCIAL_MANUAL_TASKS_TABLE = gql`
  query SocialManualTasksTable($query: TableQueryInput) {
    socialManualTasksTable(query: $query) {
      rows {
        ...SocialManualTaskFields
      }
      total
      page
      page_size
    }
  }
  ${TASK_FIELDS}
`;

export const CREATE_SOCIAL_MANUAL_TASK = gql`
  mutation CreateSocialManualTask($input: SocialManualTaskInput!) {
    createSocialManualTask(input: $input) {
      ...SocialManualTaskFields
    }
  }
  ${TASK_FIELDS}
`;

export const SET_SOCIAL_MANUAL_TASK_STATUS = gql`
  mutation SetSocialManualTaskStatus($id: ID!, $status: SocialManualTaskStatus!, $note: String) {
    setSocialManualTaskStatus(id: $id, status: $status, note: $note) {
      ...SocialManualTaskFields
    }
  }
  ${TASK_FIELDS}
`;

export const DELETE_SOCIAL_MANUAL_TASK = gql`
  mutation DeleteSocialManualTask($id: ID!) {
    deleteSocialManualTask(id: $id)
  }
`;
