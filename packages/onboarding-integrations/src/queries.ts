import { gql } from '@apollo/client';

const INTEGRATION_FIELDS = `
  key
  kind
  name
  enabled
  scopes
  rate_limit_per_minute
  key_prefix
  key_last_used_at
  last_success_at
  last_failure_at
  last_error
  updated_at
`;

const HOOK_FIELDS = `
  id
  name
  url
  events
  secret_hint
  enabled
  last_success_at
  last_failure_at
  updated_at
`;

const DELIVERY_FIELDS = `
  id
  channel
  event
  idempotency_key
  correlation_id
  status
  attempts
  next_attempt_at
  last_error
  test
  created_at
`;

const TEST_RESULT_FIELDS = `
  endpoint_id
  ok
  duration_ms
  correlation_id
  response
  error
`;

const CHANNEL_FIELDS = `
  openwa_account
  updated_at
  events {
    event
    email
    openwa
    openwa_available
    openwa_text
    replaces_aisensy
  }
`;

export const ONBOARDING_API_CATALOGUE = gql`
  query OnboardingApiCatalogue {
    onboardingApiCatalogue {
      base_url
      auth_header
      scopes
      events
      endpoints {
        id
        group
        method
        path
        summary
        scope
        applicant_proof
        request_example
        response_example
        testable
        params {
          name
          in
          type
          required
          description
        }
      }
    }
  }
`;

export const TEST_ONBOARDING_API = gql`
  mutation TestOnboardingApi($endpoint_id: ID!, $params: String) {
    testOnboardingApi(endpoint_id: $endpoint_id, params: $params) { ${TEST_RESULT_FIELDS} }
  }
`;

export const RUN_ONBOARDING_SAFE_TESTS = gql`
  mutation RunOnboardingSafeTests {
    runOnboardingSafeTests { ${TEST_RESULT_FIELDS} }
  }
`;

export const ONBOARDING_INTEGRATIONS = gql`
  query OnboardingIntegrations {
    onboardingIntegrations { ${INTEGRATION_FIELDS} }
  }
`;

export const CREATE_ONBOARDING_API_CLIENT = gql`
  mutation CreateOnboardingApiClient($input: OnboardingApiClientInput!) {
    createOnboardingApiClient(input: $input) {
      raw_key
      integration { ${INTEGRATION_FIELDS} }
    }
  }
`;

export const UPDATE_ONBOARDING_INTEGRATION = gql`
  mutation UpdateOnboardingIntegration($key: ID!, $input: OnboardingIntegrationUpdateInput!) {
    updateOnboardingIntegration(key: $key, input: $input) { ${INTEGRATION_FIELDS} }
  }
`;

export const ROTATE_ONBOARDING_API_KEY = gql`
  mutation RotateOnboardingApiKey($key: ID!) {
    rotateOnboardingApiKey(key: $key) {
      raw_key
      integration { ${INTEGRATION_FIELDS} }
    }
  }
`;

export const REVOKE_ONBOARDING_API_CLIENT = gql`
  mutation RevokeOnboardingApiClient($key: ID!) {
    revokeOnboardingApiClient(key: $key) { ${INTEGRATION_FIELDS} }
  }
`;

export const ONBOARDING_CALLBACK_HOOKS = gql`
  query OnboardingCallbackHooks {
    onboardingCallbackHooks { ${HOOK_FIELDS} }
  }
`;

export const SAVE_ONBOARDING_CALLBACK_HOOK = gql`
  mutation SaveOnboardingCallbackHook($input: OnboardingCallbackHookInput!) {
    saveOnboardingCallbackHook(input: $input) {
      secret
      hook { ${HOOK_FIELDS} }
    }
  }
`;

export const DELETE_ONBOARDING_CALLBACK_HOOK = gql`
  mutation DeleteOnboardingCallbackHook($id: ID!) {
    deleteOnboardingCallbackHook(id: $id)
  }
`;

export const TEST_ONBOARDING_CALLBACK_HOOK = gql`
  mutation TestOnboardingCallbackHook($id: ID!, $event: String) {
    testOnboardingCallbackHook(id: $id, event: $event) { ${DELIVERY_FIELDS} }
  }
`;

export const ONBOARDING_DELIVERIES_TABLE = gql`
  query OnboardingDeliveriesTable($query: TableQueryInput) {
    onboardingDeliveriesTable(query: $query) {
      total
      rows { ${DELIVERY_FIELDS} }
    }
  }
`;

export const RETRY_ONBOARDING_DELIVERY = gql`
  mutation RetryOnboardingDelivery($id: ID!) {
    retryOnboardingDelivery(id: $id) { ${DELIVERY_FIELDS} }
  }
`;

export const ONBOARDING_CHANNEL_SETTINGS = gql`
  query OnboardingChannelSettings {
    onboardingChannelSettings { ${CHANNEL_FIELDS} }
  }
`;

export const SAVE_ONBOARDING_CHANNEL_SETTINGS = gql`
  mutation SaveOnboardingChannelSettings($input: OnboardingChannelSettingsInput!) {
    saveOnboardingChannelSettings(input: $input) { ${CHANNEL_FIELDS} }
  }
`;

export const ONBOARDING_INTEGRATION_HEALTH = gql`
  query OnboardingIntegrationHealth {
    onboardingIntegrationHealth {
      deliveries_pending
      deliveries_failed
      deliveries_dead
      openwa_connected_accounts
      integrations {
        key
        name
        kind
        enabled
        healthy
        last_success_at
        last_failure_at
      }
    }
  }
`;

export const VALIDATE_ONBOARDING_INTEGRATION = gql`
  query ValidateOnboardingIntegration {
    validateOnboardingIntegration {
      key
      status
      message
      detail
    }
  }
`;

export const ONBOARDING_INTEGRATION_LOGS_TABLE = gql`
  query OnboardingIntegrationLogsTable($query: TableQueryInput) {
    onboardingIntegrationLogsTable(query: $query) {
      total
      rows {
        id
        kind
        status
        source
        integration
        event_type
        correlation_id
        applicant_id
        meeting_id
        request_no
        crm_lead_id
        duration_ms
        retry_count
        error
        summary
        request
        response
        delivery_id
        created_at
      }
    }
  }
`;
