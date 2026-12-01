import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  MutationAuthenticateSimulatorSessionArgs,
  MutationConfirmSimulatorAuthenticationArgs,
  MutationHumanTakeoverSimulatorArgs,
  MutationResumeSimulatorAutomationArgs,
  MutationRunSimulatorStepsArgs,
  MutationSetSimulatorNetworkArgs,
  QuerySimulatorDeviceArgs,
  QuerySimulatorLiveStateArgs,
  QuerySimulatorScreenshotArgs,
  QuerySimulatorSessionArgs,
  QuerySimulatorSnapshotArgs,
  SimulatorDevice,
  SimulatorLiveState,
  SimulatorSession,
  SimulatorSnapshot,
  SimulatorStepsOutcome,
} from '@duncit/gql-types';

export type WorkspaceSession = Pick<
  SimulatorSession,
  | 'id'
  | 'owner_id'
  | 'owner_name'
  | 'application_key'
  | 'application_name'
  | 'environment'
  | 'device_id'
  | 'device_name'
  | 'browser'
  | 'width'
  | 'height'
  | 'touch'
  | 'frame'
  | 'network_profile'
  | 'mode'
  | 'control'
  | 'status'
  | 'live'
  | 'read_only'
  | 'account_label'
  | 'auth_status'
  | 'auth_code'
  | 'verified_roles'
  | 'url'
  | 'title'
  | 'recording_id'
  | 'error_code'
  | 'error_message'
  | 'close_reason'
  | 'created_at'
  | 'ended_at'
>;

/** What the browser shows right now; the same facts arrive with every live event. */
export type LiveInfo = Pick<SimulatorLiveState, 'url' | 'title' | 'width' | 'height' | 'guard_ok'>;

const SESSION_FIELDS = `
  id
  owner_id
  owner_name
  application_key
  application_name
  environment
  device_id
  device_name
  browser
  width
  height
  touch
  frame
  network_profile
  mode
  control
  status
  live
  read_only
  account_label
  auth_status
  auth_code
  verified_roles
  url
  title
  recording_id
  error_code
  error_message
  close_reason
  created_at
  ended_at
`;

const INFO_FIELDS = `
  url
  title
  width
  height
  guard_ok
`;

export const SIMULATOR_SESSION: TypedDocumentNode<{ simulatorSession: WorkspaceSession }, QuerySimulatorSessionArgs> = gql`
  query TechSimulatorSession($id: ID!) {
    simulatorSession(id: $id) { ${SESSION_FIELDS} }
  }
`;

export const SIMULATOR_LIVE_STATE: TypedDocumentNode<{ simulatorLiveState: LiveInfo | null }, QuerySimulatorLiveStateArgs> = gql`
  query TechSimulatorLiveState($session_id: ID!) {
    simulatorLiveState(session_id: $session_id) { ${INFO_FIELDS} }
  }
`;

export const SIMULATOR_SAFE_AREA: TypedDocumentNode<
  { simulatorDevice: Pick<SimulatorDevice, 'id' | 'safe_area_top' | 'safe_area_bottom'> },
  QuerySimulatorDeviceArgs
> = gql`
  query TechSimulatorSafeArea($id: ID!) {
    simulatorDevice(id: $id) {
      id
      safe_area_top
      safe_area_bottom
    }
  }
`;

export const SIMULATOR_SNAPSHOT: TypedDocumentNode<{ simulatorSnapshot: SimulatorSnapshot }, QuerySimulatorSnapshotArgs> = gql`
  query TechSimulatorSnapshot($session_id: ID!) {
    simulatorSnapshot(session_id: $session_id) {
      url
      title
      snapshot
      truncated
    }
  }
`;

export const SIMULATOR_SCREENSHOT: TypedDocumentNode<{ simulatorScreenshot: { data_url: string } }, QuerySimulatorScreenshotArgs> = gql`
  query TechSimulatorScreenshot($session_id: ID!) {
    simulatorScreenshot(session_id: $session_id) {
      data_url
    }
  }
`;

export const RUN_SIMULATOR_STEPS: TypedDocumentNode<
  { runSimulatorSteps: Pick<SimulatorStepsOutcome, 'ok' | 'results'> & { session: LiveInfo } },
  MutationRunSimulatorStepsArgs
> = gql`
  mutation TechSimulatorRunSteps($session_id: ID!, $steps: [SimulatorStepInput!]!) {
    runSimulatorSteps(session_id: $session_id, steps: $steps) {
      ok
      results {
        index
        action
        ok
        duration_ms
        code
        message
      }
      session { ${INFO_FIELDS} }
    }
  }
`;

export const SET_SIMULATOR_NETWORK: TypedDocumentNode<{ setSimulatorNetwork: LiveInfo }, MutationSetSimulatorNetworkArgs> = gql`
  mutation TechSimulatorSetNetwork($session_id: ID!, $profile: SimulatorNetworkProfile!) {
    setSimulatorNetwork(session_id: $session_id, profile: $profile) { ${INFO_FIELDS} }
  }
`;

export const TAKE_OVER_SIMULATOR: TypedDocumentNode<{ humanTakeoverSimulator: WorkspaceSession }, MutationHumanTakeoverSimulatorArgs> = gql`
  mutation TechSimulatorTakeOver($session_id: ID!) {
    humanTakeoverSimulator(session_id: $session_id) { ${SESSION_FIELDS} }
  }
`;

export const GIVE_BACK_SIMULATOR: TypedDocumentNode<{ resumeSimulatorAutomation: WorkspaceSession }, MutationResumeSimulatorAutomationArgs> = gql`
  mutation TechSimulatorGiveBack($session_id: ID!) {
    resumeSimulatorAutomation(session_id: $session_id) { ${SESSION_FIELDS} }
  }
`;

export const CONFIRM_SIMULATOR_SIGN_IN: TypedDocumentNode<
  { confirmSimulatorAuthentication: WorkspaceSession },
  MutationConfirmSimulatorAuthenticationArgs
> = gql`
  mutation TechSimulatorConfirmSignIn($session_id: ID!) {
    confirmSimulatorAuthentication(session_id: $session_id) { ${SESSION_FIELDS} }
  }
`;

export const SIGN_IN_SIMULATOR: TypedDocumentNode<{ authenticateSimulatorSession: WorkspaceSession }, MutationAuthenticateSimulatorSessionArgs> = gql`
  mutation TechSimulatorSignIn($session_id: ID!, $account_id: ID!) {
    authenticateSimulatorSession(session_id: $session_id, account_id: $account_id) { ${SESSION_FIELDS} }
  }
`;
