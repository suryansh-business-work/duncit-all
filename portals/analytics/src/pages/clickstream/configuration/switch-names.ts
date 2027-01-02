/**
 * Each Clickstream switch's name, by its server key (server:
 * clickstream.features.ts). The names match the server's own messages ("MCP
 * Analytics Access is switched off…"), so an error points at the switch that
 * reads that way here. Written out for the localization gate.
 */
const SWITCH_NAMES: Readonly<Record<string, string>> = {
  master: 'analytics.clickstream.switches.names.master',
  platform_android: 'analytics.clickstream.switches.names.platform_android',
  platform_ios: 'analytics.clickstream.switches.names.platform_ios',
  platform_mweb: 'analytics.clickstream.switches.names.platform_mweb',
  platform_crm_android: 'analytics.clickstream.switches.names.platform_crm_android',
  platform_crm_ios: 'analytics.clickstream.switches.names.platform_crm_ios',
  essential: 'analytics.clickstream.switches.names.essential',
  presented: 'analytics.clickstream.switches.names.presented',
  impression: 'analytics.clickstream.switches.names.impression',
  viewed: 'analytics.clickstream.switches.names.viewed',
  click_touch: 'analytics.clickstream.switches.names.click_touch',
  scroll: 'analytics.clickstream.switches.names.scroll',
  gesture: 'analytics.clickstream.switches.names.gesture',
  visibility: 'analytics.clickstream.switches.names.visibility',
  form_metadata: 'analytics.clickstream.switches.names.form_metadata',
  search: 'analytics.clickstream.switches.names.search',
  navigation: 'analytics.clickstream.switches.names.navigation',
  business: 'analytics.clickstream.switches.names.business',
  heatmap_collection: 'analytics.clickstream.switches.names.heatmap_collection',
  journey: 'analytics.clickstream.switches.names.journey',
  cross_platform: 'analytics.clickstream.switches.names.cross_platform',
  rage_click: 'analytics.clickstream.switches.names.rage_click',
  dead_click: 'analytics.clickstream.switches.names.dead_click',
  error_tracking: 'analytics.clickstream.switches.names.error_tracking',
  network_metadata: 'analytics.clickstream.switches.names.network_metadata',
  performance: 'analytics.clickstream.switches.names.performance',
  campaign_attribution: 'analytics.clickstream.switches.names.campaign_attribution',
  session_replay: 'analytics.clickstream.switches.names.session_replay',
  ui_snapshots: 'analytics.clickstream.switches.names.ui_snapshots',
  ui_state_delta: 'analytics.clickstream.switches.names.ui_state_delta',
  screen_recording: 'analytics.clickstream.switches.names.screen_recording',
  simulator_reconstruction: 'analytics.clickstream.switches.names.simulator_reconstruction',
  heatmap_processing: 'analytics.clickstream.switches.names.heatmap_processing',
  live_activity: 'analytics.clickstream.switches.names.live_activity',
  behaviour_intelligence: 'analytics.clickstream.switches.names.behaviour_intelligence',
  predictive_analytics: 'analytics.clickstream.switches.names.predictive_analytics',
  ai_root_cause: 'analytics.clickstream.switches.names.ai_root_cause',
  test_generation: 'analytics.clickstream.switches.names.test_generation',
  data_export: 'analytics.clickstream.switches.names.data_export',
  mcp_access: 'analytics.clickstream.switches.names.mcp_access',
  auto_aggregation: 'analytics.clickstream.switches.names.auto_aggregation',
  auto_compression: 'analytics.clickstream.switches.names.auto_compression',
  auto_retention_cleanup: 'analytics.clickstream.switches.names.auto_retention_cleanup',
  threshold_cleanup: 'analytics.clickstream.switches.names.threshold_cleanup',
};

/** A switch's name; a switch the server adds before this list knows it reads as its key, never blank. */
export function switchName(t: (key: string) => string, key: string): string {
  const nameKey = SWITCH_NAMES[key];
  return nameKey ? t(nameKey) : key;
}

/** What each switch does, by the same server key. Written out for the localization gate. */
const SWITCH_ABOUT: Readonly<Record<string, string>> = {
  master: 'analytics.clickstream.switches.about.master',
  platform_android: 'analytics.clickstream.switches.about.platform_android',
  platform_ios: 'analytics.clickstream.switches.about.platform_ios',
  platform_mweb: 'analytics.clickstream.switches.about.platform_mweb',
  platform_crm_android: 'analytics.clickstream.switches.about.platform_crm_android',
  platform_crm_ios: 'analytics.clickstream.switches.about.platform_crm_ios',
  essential: 'analytics.clickstream.switches.about.essential',
  presented: 'analytics.clickstream.switches.about.presented',
  impression: 'analytics.clickstream.switches.about.impression',
  viewed: 'analytics.clickstream.switches.about.viewed',
  click_touch: 'analytics.clickstream.switches.about.click_touch',
  scroll: 'analytics.clickstream.switches.about.scroll',
  gesture: 'analytics.clickstream.switches.about.gesture',
  visibility: 'analytics.clickstream.switches.about.visibility',
  form_metadata: 'analytics.clickstream.switches.about.form_metadata',
  search: 'analytics.clickstream.switches.about.search',
  navigation: 'analytics.clickstream.switches.about.navigation',
  business: 'analytics.clickstream.switches.about.business',
  heatmap_collection: 'analytics.clickstream.switches.about.heatmap_collection',
  journey: 'analytics.clickstream.switches.about.journey',
  cross_platform: 'analytics.clickstream.switches.about.cross_platform',
  rage_click: 'analytics.clickstream.switches.about.rage_click',
  dead_click: 'analytics.clickstream.switches.about.dead_click',
  error_tracking: 'analytics.clickstream.switches.about.error_tracking',
  network_metadata: 'analytics.clickstream.switches.about.network_metadata',
  performance: 'analytics.clickstream.switches.about.performance',
  campaign_attribution: 'analytics.clickstream.switches.about.campaign_attribution',
  session_replay: 'analytics.clickstream.switches.about.session_replay',
  ui_snapshots: 'analytics.clickstream.switches.about.ui_snapshots',
  ui_state_delta: 'analytics.clickstream.switches.about.ui_state_delta',
  screen_recording: 'analytics.clickstream.switches.about.screen_recording',
  simulator_reconstruction: 'analytics.clickstream.switches.about.simulator_reconstruction',
  heatmap_processing: 'analytics.clickstream.switches.about.heatmap_processing',
  live_activity: 'analytics.clickstream.switches.about.live_activity',
  behaviour_intelligence: 'analytics.clickstream.switches.about.behaviour_intelligence',
  predictive_analytics: 'analytics.clickstream.switches.about.predictive_analytics',
  ai_root_cause: 'analytics.clickstream.switches.about.ai_root_cause',
  test_generation: 'analytics.clickstream.switches.about.test_generation',
  data_export: 'analytics.clickstream.switches.about.data_export',
  mcp_access: 'analytics.clickstream.switches.about.mcp_access',
  auto_aggregation: 'analytics.clickstream.switches.about.auto_aggregation',
  auto_compression: 'analytics.clickstream.switches.about.auto_compression',
  auto_retention_cleanup: 'analytics.clickstream.switches.about.auto_retention_cleanup',
  threshold_cleanup: 'analytics.clickstream.switches.about.threshold_cleanup',
};

/** What a switch does; nothing for one the server adds before this list knows it. */
export function switchAbout(t: (key: string) => string, key: string): string | undefined {
  const aboutKey = SWITCH_ABOUT[key];
  return aboutKey ? t(aboutKey) : undefined;
}
