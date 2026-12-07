import {
  appFilter,
  appLabel,
  appOf,
  channelKeysFor,
  CRM_CHANNEL_ENV_KEYS,
  CRM_WORKFLOW_FILES,
  MEMBER_WORKFLOW_FILES,
  releaseChannelKeys,
  VENUE_CHANNEL_CONFIG_FIELDS,
  VENUE_CHANNEL_ENV_KEYS,
  VENUE_WORKFLOW_FILES,
  workflowFileFor,
  workflowSubmitsToPlay,
} from '../../appBuild.apps';

/** Three apps share the build pipeline; these rules keep them apart. */

describe('appOf', () => {
  it.each([
    ['CRM', 'CRM'],
    [' crm ', 'CRM'],
    ['VENUE', 'VENUE'],
    [' venue ', 'VENUE'],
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
  });

  it('matches the member app as anything that is no other app, so rows from before the field still count', () => {
    const member = { app: { $nin: ['CRM', 'VENUE'] } };
    expect(appFilter('DUNCIT')).toEqual(member);
    expect(appFilter(null)).toEqual(member);
    expect(appFilter()).toEqual(member);
  });
});

describe('appLabel', () => {
  it('names the CRM app and leaves the member app’s wording untouched', () => {
    expect(appLabel('CRM')).toBe('Duncit CRM ');
    expect(appLabel('VENUE')).toBe('Venue Studio ');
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

  it('names the CRM keys and one workflow per platform', () => {
    expect(CRM_CHANNEL_ENV_KEYS).toEqual({ PRODUCTION: 'SLACK_CRM_ANDROID_BUILDS_CHANNEL', STAGING: 'SLACK_CRM_ANDROID_STAGING_BUILDS_CHANNEL' });
    expect(CRM_WORKFLOW_FILES).toEqual({ ANDROID: 'crm-android-build.yml', IOS: 'crm-ios-build.yml' });
  });
});

describe('releaseChannelKeys', () => {
  it('announces a Venue Studio release in its own channel first, then the member channel of the platform', () => {
    expect(releaseChannelKeys('VENUE', 'IOS')).toEqual(['SLACK_VENUE_ANDROID_BUILDS_CHANNEL', 'SLACK_IOS_BUILDS_CHANNEL']);
    expect(releaseChannelKeys('VENUE', 'ANDROID')).toEqual(['SLACK_VENUE_ANDROID_BUILDS_CHANNEL', 'SLACK_ANDROID_BUILDS_CHANNEL']);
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
    expect(workflowFileFor('VENUE', 'ANDROID')).toBe('venue-android-build.yml');
    expect(workflowFileFor('VENUE', 'IOS')).toBe('venue-ios-build.yml');
    expect(VENUE_WORKFLOW_FILES).toEqual({ ANDROID: 'venue-android-build.yml', IOS: 'venue-ios-build.yml' });
    expect(MEMBER_WORKFLOW_FILES).toEqual({ ANDROID: 'android-build.yml', IOS: 'ios-build.yml' });
  });
});

describe('workflowSubmitsToPlay', () => {
  it('lets only the member app workflow submit to Google Play itself', () => {
    expect(workflowSubmitsToPlay('DUNCIT')).toBe(true);
    expect(workflowSubmitsToPlay('CRM')).toBe(false);
    expect(workflowSubmitsToPlay('VENUE')).toBe(false);
  });
});
