import { EnvEntryModel } from '@modules/platform/envEntry/envEntry.model';

/** The settings the integration tests read Meta with. */
export const adAccount = { ads_account_id: 'act_42', ads_access_token: 'tok-42' };

export const saveAdsApp = (config: Record<string, string>, over: { name?: string; is_default?: boolean } = {}) =>
  EnvEntryModel.create({ name: 'Main app', category: 'SOCIAL_FACEBOOK', is_default: true, config, ...over });
