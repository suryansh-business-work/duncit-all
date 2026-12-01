import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  MutationSetSimulatorEmergencyStopArgs,
  MutationUpdateSimulatorSettingsArgs,
  SimulatorSettings,
} from '@duncit/gql-types';

export type Settings = SimulatorSettings;

const SETTINGS_FIELDS = gql`
  fragment TechSimulatorAdminSettingsFields on SimulatorSettings {
    emergency_stop
    limits {
      max_sessions
      max_sessions_per_user
      max_session_minutes
      idle_minutes
      max_recording_minutes
      max_renders_per_user
    }
    recording {
      default_fps
      raw_retention_days
      mask_personal_text
      privacy_selectors
    }
    retention {
      activity_days
      security_days
    }
    production {
      enabled
    }
    automation {
      ai_enabled
      max_ai_steps_per_session
    }
    publishing {
      learnings_enabled
      social_enabled
      separate_approver
    }
    video {
      generation_enabled
      brand_color
      intro_title
      outro_title
    }
    resource_hosts
    updated_by_name
    updated_at
  }
`;

export const SETTINGS: TypedDocumentNode<{ simulatorSettings: Settings }> = gql`
  query TechSimulatorAdminSettings {
    simulatorSettings {
      ...TechSimulatorAdminSettingsFields
    }
  }
  ${SETTINGS_FIELDS}
`;

export const UPDATE_SETTINGS: TypedDocumentNode<{ updateSimulatorSettings: Settings }, MutationUpdateSimulatorSettingsArgs> = gql`
  mutation TechSimulatorAdminUpdateSettings($input: SimulatorSettingsInput!) {
    updateSimulatorSettings(input: $input) {
      ...TechSimulatorAdminSettingsFields
    }
  }
  ${SETTINGS_FIELDS}
`;

export const SET_EMERGENCY_STOP: TypedDocumentNode<{ setSimulatorEmergencyStop: Settings }, MutationSetSimulatorEmergencyStopArgs> = gql`
  mutation TechSimulatorAdminEmergencyStop($stopped: Boolean!) {
    setSimulatorEmergencyStop(stopped: $stopped) {
      ...TechSimulatorAdminSettingsFields
    }
  }
  ${SETTINGS_FIELDS}
`;
