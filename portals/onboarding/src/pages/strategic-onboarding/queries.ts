import { gql } from '@apollo/client';
import { STRATEGIC_ENTITY_FRAGMENT, type StrategicEntityRow } from '@duncit/strategic-network';
import type { StrategicSchedule, StrategicShortlist, StrategicWeights } from '@duncit/gql-types';

/** What the Strategic Onboarding page asks for beyond the shared network: the partner tables, starting research, shortlists, schedules and weights. */

export type AnchorRow = StrategicEntityRow;
export type ScheduleRow = Pick<StrategicSchedule, 'id' | 'anchor_id' | 'anchor_name' | 'every_days' | 'next_run_at' | 'last_error'>;
export type ShortlistRow = Pick<StrategicShortlist, 'id' | 'name' | 'note' | 'created_by' | 'created_at'> & { entities: Array<Pick<StrategicEntityRow, 'id' | 'name' | 'entity_type'>> };
export type Weights = Omit<StrategicWeights, '__typename'>;

export const STRATEGIC_ANCHORS_TABLE = gql`
  query StrategicAnchorsTable($type: StrategicType!, $query: TableQueryInput) {
    strategicAnchorsTable(type: $type, query: $query) {
      rows {
        ...StrategicEntityFields
      }
      total
    }
  }
  ${STRATEGIC_ENTITY_FRAGMENT}
`;

export const START_STRATEGIC_RESEARCH = gql`
  mutation StartStrategicResearch($anchor_ids: [ID!]!, $input: StrategicResearchInput!) {
    startStrategicResearch(anchor_ids: $anchor_ids, input: $input) {
      id
      anchor_id
    }
  }
`;

const SCHEDULE = gql`
  fragment StrategicScheduleFields on StrategicSchedule {
    id
    anchor_id
    anchor_name
    every_days
    next_run_at
    last_error
  }
`;

export const SCHEDULE_STRATEGIC_RESEARCH = gql`
  mutation ScheduleStrategicResearch($anchor_id: ID!, $every_days: Int!, $input: StrategicResearchInput!) {
    scheduleStrategicResearch(anchor_id: $anchor_id, every_days: $every_days, input: $input) {
      ...StrategicScheduleFields
    }
  }
  ${SCHEDULE}
`;

export const STRATEGIC_SCHEDULES = gql`
  query StrategicSchedules {
    strategicSchedules {
      ...StrategicScheduleFields
    }
  }
  ${SCHEDULE}
`;

export const DELETE_STRATEGIC_SCHEDULE = gql`
  mutation DeleteStrategicSchedule($id: ID!) {
    deleteStrategicSchedule(id: $id)
  }
`;

export const STRATEGIC_SHORTLISTS = gql`
  query StrategicShortlists($anchor_id: ID!) {
    strategicShortlists(anchor_id: $anchor_id) {
      id
      name
      note
      created_by
      created_at
      entities {
        id
        name
        entity_type
      }
    }
  }
`;

export const SAVE_STRATEGIC_SHORTLIST = gql`
  mutation SaveStrategicShortlist($input: StrategicShortlistInput!) {
    saveStrategicShortlist(input: $input) {
      id
    }
  }
`;

export const DELETE_STRATEGIC_SHORTLIST = gql`
  mutation DeleteStrategicShortlist($id: ID!) {
    deleteStrategicShortlist(id: $id)
  }
`;

export const STRATEGIC_SETTINGS = gql`
  query StrategicSettings {
    strategicSettings {
      category
      proximity
      events
      pricing
      capacity
      contact
      version
    }
  }
`;

export const UPDATE_STRATEGIC_SETTINGS = gql`
  mutation UpdateStrategicSettings($input: StrategicWeightsInput!) {
    updateStrategicSettings(input: $input) {
      version
    }
  }
`;

/** Only the name: the network reads the rest of the centre itself. */
export const STRATEGIC_ANCHOR_NAME = gql`
  query StrategicAnchorName($id: ID!) {
    strategicEntity(id: $id) {
      id
      name
    }
  }
`;
