import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  ClickstreamConfig,
  ClickstreamConfigVersion,
  ClickstreamEffectiveConfig,
  ClickstreamRegisteredEvent,
  ClickstreamRule,
  MutationImportClickstreamConfigArgs,
  MutationManageClickstreamExclusionsArgs,
  MutationManageClickstreamSamplingArgs,
  MutationSaveClickstreamRuleArgs,
  MutationToggleClickstreamFeatureArgs,
  MutationUpdateClickstreamConfigArgs,
  QueryGetClickstreamEffectiveConfigArgs,
} from '@duncit/gql-types';

export type { ClickstreamConfig, ClickstreamRule, ClickstreamSwitch } from '@duncit/gql-types';

const RULE_FIELDS = 'id scope match match_label platform features { key enabled } sample_rate enabled starts_at expires_at live reason updated_at';

/** The whole configuration every Configuration tab reads, and what each change answers with. */
const CONFIG_FIELDS = `
  environment
  version
  killed
  kill_reason
  kill_at
  throttle
  throttle_reason
  switches { key group enabled default_enabled sensitive collection source }
  limits { batch_size flush_interval_ms max_queue max_events_per_session max_events_per_user_day max_payload_bytes sample_rate replay_sample_rate config_refresh_seconds config_ttl_seconds slow_api_ms }
  recording { fps resolution_scale max_duration_seconds max_bytes max_per_user_day max_per_day upload_max_bytes wifi_only min_battery_pct error_triggered }
  quotas { max_storage_mb max_daily_events max_replay_mb max_recording_mb max_queue max_cpu_pct max_memory_pct max_bandwidth_mb_day warning_pct critical_pct }
  privacy { excluded_screens excluded_components }
  retention { data_type days default_days }
  rules { ${RULE_FIELDS} }
  updated_at
`;

export const CLICKSTREAM_CONFIG: TypedDocumentNode<{ getClickstreamConfig: ClickstreamConfig }> = gql`
  query ClickstreamConfig {
    getClickstreamConfig { ${CONFIG_FIELDS} }
  }
`;

type ConfigResult<K extends string, V> = TypedDocumentNode<Record<K, ClickstreamConfig>, V>;

export const UPDATE_CLICKSTREAM_CONFIG: ConfigResult<'updateClickstreamConfig', MutationUpdateClickstreamConfigArgs> = gql`
  mutation UpdateClickstreamConfig($input: ClickstreamSettingsInput!) {
    updateClickstreamConfig(input: $input) { ${CONFIG_FIELDS} }
  }
`;

export const TOGGLE_CLICKSTREAM_FEATURE: ConfigResult<'toggleClickstreamFeature', MutationToggleClickstreamFeatureArgs> = gql`
  mutation ToggleClickstreamFeature($input: ClickstreamToggleInput!) {
    toggleClickstreamFeature(input: $input) { ${CONFIG_FIELDS} }
  }
`;

export const MANAGE_CLICKSTREAM_SAMPLING: ConfigResult<'manageClickstreamSampling', MutationManageClickstreamSamplingArgs> = gql`
  mutation ManageClickstreamSampling($input: ClickstreamSamplingInput!) {
    manageClickstreamSampling(input: $input) { ${CONFIG_FIELDS} }
  }
`;

export const MANAGE_CLICKSTREAM_EXCLUSIONS: ConfigResult<'manageClickstreamExclusions', MutationManageClickstreamExclusionsArgs> = gql`
  mutation ManageClickstreamExclusions($input: ClickstreamExclusionsInput!) {
    manageClickstreamExclusions(input: $input) { ${CONFIG_FIELDS} }
  }
`;

export const EMERGENCY_DISABLE: ConfigResult<'emergencyDisableClickstream', { reason: string }> = gql`
  mutation EmergencyDisableClickstream($reason: String!) {
    emergencyDisableClickstream(reason: $reason) { ${CONFIG_FIELDS} }
  }
`;

export const CLEAR_EMERGENCY: ConfigResult<'clearClickstreamEmergency', { reason: string }> = gql`
  mutation ClearClickstreamEmergency($reason: String!) {
    clearClickstreamEmergency(reason: $reason) { ${CONFIG_FIELDS} }
  }
`;

export const RESET_CLICKSTREAM_CONFIG: ConfigResult<'resetClickstreamConfig', { reason: string }> = gql`
  mutation ResetClickstreamConfig($reason: String!) {
    resetClickstreamConfig(reason: $reason) { ${CONFIG_FIELDS} }
  }
`;

export const IMPORT_CLICKSTREAM_CONFIG: ConfigResult<'importClickstreamConfig', MutationImportClickstreamConfigArgs> = gql`
  mutation ImportClickstreamConfig($input: ClickstreamImportInput!) {
    importClickstreamConfig(input: $input) { ${CONFIG_FIELDS} }
  }
`;

export const ROLLBACK_CLICKSTREAM_CONFIG: ConfigResult<'rollbackClickstreamConfig', { version: number; reason: string }> = gql`
  mutation RollbackClickstreamConfig($version: Int!, $reason: String!) {
    rollbackClickstreamConfig(version: $version, reason: $reason) { ${CONFIG_FIELDS} }
  }
`;

export const SAVE_CLICKSTREAM_RULE: TypedDocumentNode<{ saveClickstreamRule: ClickstreamRule }, MutationSaveClickstreamRuleArgs> = gql`
  mutation SaveClickstreamRule($input: ClickstreamRuleInput!) {
    saveClickstreamRule(input: $input) { ${RULE_FIELDS} }
  }
`;

export const DELETE_CLICKSTREAM_RULE: TypedDocumentNode<{ deleteClickstreamRule: boolean }, { id: string; reason: string }> = gql`
  mutation DeleteClickstreamRule($id: ID!, $reason: String!) {
    deleteClickstreamRule(id: $id, reason: $reason)
  }
`;

export const CLICKSTREAM_EFFECTIVE_CONFIG: TypedDocumentNode<{ getClickstreamEffectiveConfig: ClickstreamEffectiveConfig }, QueryGetClickstreamEffectiveConfigArgs> = gql`
  query ClickstreamEffectiveConfig($platform: String!, $app_version: String, $user_id: ID, $segment: String) {
    getClickstreamEffectiveConfig(platform: $platform, app_version: $app_version, user_id: $user_id, segment: $segment) {
      version
      enabled
      killed
      throttle
      switches { key group enabled default_enabled sensitive collection source }
      sample_rate
      replay_sample_rate
      disabled_events
      excluded_screens
      screen_rules { screen all_off events_off record }
      component_rules { component all_off events_off }
    }
  }
`;

export const CLICKSTREAM_EVENT_REGISTRY: TypedDocumentNode<{ getClickstreamEventRegistry: ClickstreamRegisteredEvent[] }, { category?: string | null }> = gql`
  query ClickstreamEventRegistry($category: String) {
    getClickstreamEventRegistry(category: $category) { name category feature priority data_class description }
  }
`;

export const CLICKSTREAM_CONFIG_VERSIONS: TypedDocumentNode<{ listClickstreamConfigVersions: ClickstreamConfigVersion[] }, { limit?: number | null }> = gql`
  query ClickstreamConfigVersions($limit: Int) {
    listClickstreamConfigVersions(limit: $limit) { version action reason summary changed_by_name created_at }
  }
`;

export const EXPORT_CLICKSTREAM_CONFIG: TypedDocumentNode<{ exportClickstreamConfig: string }> = gql`
  query ExportClickstreamConfig {
    exportClickstreamConfig
  }
`;
