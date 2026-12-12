import {
  APP_CHANNEL_CONFIGS,
  appFilter,
  appLabel,
  appOf,
  channelConfigField,
  channelKeysFor,
  CRM_CHANNEL_CONFIG_FIELDS,
  CRM_CHANNEL_ENV_KEYS,
  CRM_WORKFLOW_FILES,
  MEMBER_WORKFLOW_FILES,
  NAMED_APPS,
  releaseChannelKeys,
  STUDIO_WORKFLOW_FILES,
  VENUE_CHANNEL_CONFIG_FIELDS,
  VENUE_CHANNEL_ENV_KEYS,
  VENUE_WORKFLOW_FILES,
  workflowFileFor,
  workflowSubmitsToPlay,
} from '../../appBuild.apps';

/** Seven apps share the build pipeline; these rules keep them apart. */

describe('appOf', () => {
  it.each([
    ['CRM', 'CRM'],
    [' crm ', 'CRM'],
    ['VENUE', 'VENUE'],
    [' venue ', 'VENUE'],
    ['host', 'HOST'],
    ['CLUB', 'CLUB'],
    [' Brand ', 'BRAND'],
    ['gig', 'GIG'],
    ['DUNCIT', 'DUNCIT'],
    ['', 'DUNCIT'],
    [null, 'DUNCIT'],
    [undefined, 'DUNCIT'],
    ['SOMETHING', 'DUNCIT'],
  ])('reads %p as %s', (raw, app) => {
    expect(appOf(raw)).toBe(app);
  });
});

describe('appFilter', () => {
  it('matches CRM and Venue Studio rows exactly', () => {
    expect(appFilter('CRM')).toEqual({ app: 'CRM' });
    expect(appFilter('VENUE')).toEqual({ app: 'VENUE' });
    expect(appFilter('GIG')).toEqual({ app: 'GIG' });
  });

  it('matches the member app as anything that is no other app, so rows from before the field still count', () => {
    expect(NAMED_APPS).toEqual(['CRM', 'VENUE', 'HOST', 'CLUB', 'BRAND', 'GIG']);
    const member = { app: { $nin: ['CRM', 'VENUE', 'HOST', 'CLUB', 'BRAND', 'GIG'] } };
    expect(appFilter('DUNCIT')).toEqual(member);
    expect(appFilter(null)).toEqual(member);
    expect(appFilter()).toEqual(member);
  });
});

describe('appLabel', () => {
  it('names the CRM app and leaves the member app’s wording untouched', () => {
    expect(appLabel('CRM')).toBe('Duncit CRM ');
    expect(appLabel('VENUE')).toBe('Venue Studio ');
    expect(appLabel('HOST')).toBe('Host Studio ');
    expect(appLabel('CLUB')).toBe('Club Admin Studio ');
    expect(appLabel('BRAND')).toBe('Brand Studio ');
    expect(appLabel('GIG')).toBe('Gig Jobs ');
    expect(appLabel('DUNCIT')).toBe('');
    expect(appLabel(undefined)).toBe('');
  });
});

describe('channelKeysFor', () => {
  const member = {
    production: { ANDROID: 'ANDROID_PROD', IOS: 'IOS_PROD' },
    staging: { ANDROID: 'ANDROID_STAGING', IOS: 'IOS_STAGING' },
  };

  it('tries the CRM staging channel, then CRM production, then the member app channels', () => {
    expect(channelKeysFor({ platform: 'ANDROID', app_env: 'STAGING', app: 'CRM' }, member)).toEqual([
      CRM_CHANNEL_ENV_KEYS.STAGING,
      CRM_CHANNEL_ENV_KEYS.PRODUCTION,
      'ANDROID_STAGING',
      'ANDROID_PROD',
    ]);
    expect(channelKeysFor({ platform: 'ANDROID', app_env: 'PRODUCTION', app: 'CRM' }, member)).toEqual([
      CRM_CHANNEL_ENV_KEYS.PRODUCTION,
      'ANDROID_PROD',
    ]);
  });

  it('sends CRM iOS builds to the same CRM channels, then falls back to the member iOS channels', () => {
    expect(channelKeysFor({ platform: 'IOS', app_env: 'STAGING', app: 'CRM' }, member)).toEqual([
      CRM_CHANNEL_ENV_KEYS.STAGING,
      CRM_CHANNEL_ENV_KEYS.PRODUCTION,
      'IOS_STAGING',
      'IOS_PROD',
    ]);
    expect(channelKeysFor({ platform: 'IOS', app_env: 'PRODUCTION', app: 'CRM' }, member)).toEqual([
      CRM_CHANNEL_ENV_KEYS.PRODUCTION,
      'IOS_PROD',
    ]);
  });

  it('keeps the member app exactly as before: staging then production', () => {
    expect(channelKeysFor({ platform: 'IOS', app_env: 'STAGING', app: 'DUNCIT' }, member)).toEqual(['IOS_STAGING', 'IOS_PROD']);
    expect(channelKeysFor({ platform: 'ANDROID', app_env: 'PRODUCTION' }, member)).toEqual(['ANDROID_PROD']);
  });

  it('tries the Venue Studio channels first, then falls back to the member app channels of the platform', () => {
    expect(channelKeysFor({ platform: 'IOS', app_env: 'STAGING', app: 'VENUE' }, member)).toEqual([
      'SLACK_VENUE_ANDROID_STAGING_BUILDS_CHANNEL',
      'SLACK_VENUE_ANDROID_BUILDS_CHANNEL',
      'IOS_STAGING',
      'IOS_PROD',
    ]);
    expect(channelKeysFor({ platform: 'ANDROID', app_env: 'PRODUCTION', app: 'VENUE' }, member)).toEqual([
      'SLACK_VENUE_ANDROID_BUILDS_CHANNEL',
      'ANDROID_PROD',
    ]);
  });

  it('names the Venue Studio keys and the env entry fields behind them', () => {
    expect(VENUE_CHANNEL_ENV_KEYS).toEqual({ PRODUCTION: 'SLACK_VENUE_ANDROID_BUILDS_CHANNEL', STAGING: 'SLACK_VENUE_ANDROID_STAGING_BUILDS_CHANNEL' });
    expect(VENUE_CHANNEL_CONFIG_FIELDS).toEqual({
      PRODUCTION: 'config.venue_android_builds_channel',
      STAGING: 'config.venue_android_staging_builds_channel',
    });
  });

  it('tries a new studio app’s own channels before the member app’s', () => {
    expect(channelKeysFor({ platform: 'IOS', app_env: 'STAGING', app: 'BRAND' }, member)).toEqual([
      'SLACK_BRAND_ANDROID_STAGING_BUILDS_CHANNEL',
      'SLACK_BRAND_ANDROID_BUILDS_CHANNEL',
      'IOS_STAGING',
      'IOS_PROD',
    ]);
    expect(channelKeysFor({ platform: 'ANDROID', app_env: 'PRODUCTION', app: 'GIG' }, member)).toEqual(['SLACK_GIG_ANDROID_BUILDS_CHANNEL', 'ANDROID_PROD']);
  });

  it('names the CRM keys and one workflow per platform', () => {
    expect(CRM_CHANNEL_ENV_KEYS).toEqual({ PRODUCTION: 'SLACK_CRM_ANDROID_BUILDS_CHANNEL', STAGING: 'SLACK_CRM_ANDROID_STAGING_BUILDS_CHANNEL' });
    expect(CRM_WORKFLOW_FILES).toEqual({ ANDROID: 'crm-android-build.yml', IOS: 'crm-ios-build.yml' });
    expect(CRM_CHANNEL_CONFIG_FIELDS).toEqual({ PRODUCTION: 'config.crm_android_builds_channel', STAGING: 'config.crm_android_staging_builds_channel' });
  });
});

describe('channelConfigField', () => {
  it('reads the env entry field of a channel key from the env registry', () => {
    expect(channelConfigField('SLACK_HOST_ANDROID_BUILDS_CHANNEL')).toBe('config.host_android_builds_channel');
    expect(channelConfigField('SLACK_CLUB_ANDROID_STAGING_BUILDS_CHANNEL')).toBe('config.club_android_staging_builds_channel');
  });

  it('refuses a key the env registry does not know, so a typo cannot save to a field nobody reads', () => {
    expect(() => channelConfigField('SLACK_NOPE_CHANNEL')).toThrow('SLACK_NOPE_CHANNEL is not in the env registry (env-registry.json).');
  });
});

describe('APP_CHANNEL_CONFIGS', () => {
  it('lists every app but the member app, in the registry order, with its keys and fields', () => {
    expect(APP_CHANNEL_CONFIGS.map((config) => config.app)).toEqual(['CRM', 'VENUE', 'HOST', 'CLUB', 'BRAND', 'GIG']);
    expect(APP_CHANNEL_CONFIGS.find((config) => config.app === 'VENUE')).toEqual({
      app: 'VENUE',
      keys: VENUE_CHANNEL_ENV_KEYS,
      fields: VENUE_CHANNEL_CONFIG_FIELDS,
    });
    expect(APP_CHANNEL_CONFIGS.find((config) => config.app === 'GIG')).toEqual({
      app: 'GIG',
      keys: { PRODUCTION: 'SLACK_GIG_ANDROID_BUILDS_CHANNEL', STAGING: 'SLACK_GIG_ANDROID_STAGING_BUILDS_CHANNEL' },
      fields: { PRODUCTION: 'config.gig_android_builds_channel', STAGING: 'config.gig_android_staging_builds_channel' },
    });
  });
});

describe('releaseChannelKeys', () => {
  it('announces a Venue Studio release in its own channel first, then the member channel of the platform', () => {
    expect(releaseChannelKeys('VENUE', 'IOS')).toEqual(['SLACK_VENUE_ANDROID_BUILDS_CHANNEL', 'SLACK_IOS_BUILDS_CHANNEL']);
    expect(releaseChannelKeys('VENUE', 'ANDROID')).toEqual(['SLACK_VENUE_ANDROID_BUILDS_CHANNEL', 'SLACK_ANDROID_BUILDS_CHANNEL']);
    expect(releaseChannelKeys('HOST', 'IOS')).toEqual(['SLACK_HOST_ANDROID_BUILDS_CHANNEL', 'SLACK_IOS_BUILDS_CHANNEL']);
  });

  it('keeps the member app on its one channel per platform', () => {
    expect(releaseChannelKeys('DUNCIT', 'IOS')).toBe('SLACK_IOS_BUILDS_CHANNEL');
  });
});

describe('workflowFileFor', () => {
  it('dispatches each app to its own workflow on each platform', () => {
    expect(workflowFileFor('DUNCIT', 'ANDROID')).toBe('android-build.yml');
    expect(workflowFileFor('DUNCIT', 'IOS')).toBe('ios-build.yml');
    expect(workflowFileFor('CRM', 'ANDROID')).toBe('crm-android-build.yml');
    expect(workflowFileFor('CRM', 'IOS')).toBe('crm-ios-build.yml');
    expect(STUDIO_WORKFLOW_FILES).toEqual({ ANDROID: 'studio-android-build.yml', IOS: 'studio-ios-build.yml' });
    for (const app of ['VENUE', 'HOST', 'CLUB', 'BRAND', 'GIG'] as const) {
      expect(workflowFileFor(app, 'ANDROID')).toBe('studio-android-build.yml');
      expect(workflowFileFor(app, 'IOS')).toBe('studio-ios-build.yml');
    }
    expect(VENUE_WORKFLOW_FILES).toBe(STUDIO_WORKFLOW_FILES);
    expect(MEMBER_WORKFLOW_FILES).toEqual({ ANDROID: 'android-build.yml', IOS: 'ios-build.yml' });
  });
});

describe('workflowSubmitsToPlay', () => {
  it('lets only the member app workflow submit to Google Play itself', () => {
    expect(workflowSubmitsToPlay('DUNCIT')).toBe(true);
    expect(workflowSubmitsToPlay('CRM')).toBe(false);
    expect(workflowSubmitsToPlay('VENUE')).toBe(false);
    expect(workflowSubmitsToPlay('HOST')).toBe(false);
  });
});
