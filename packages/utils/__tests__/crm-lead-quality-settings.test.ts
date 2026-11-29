import { describe, expect, it } from 'vitest';
import {
  CRM_QUALITY_BAND_TONE_KEY,
  CRM_QUALITY_CHANGE_KIND_KEY,
  CRM_QUALITY_CONFIG_STATUS_KEY,
  CRM_QUALITY_CONFIG_STATUS_TONE,
  CRM_QUALITY_THRESHOLD_HINT_KEY,
} from '../src/crm-lead-quality-settings';

/** Every value the Lead Quality settings show has a copy key (and a tone where it is a chip). */
describe('CRM Lead Quality settings labels', () => {
  it('words and colours every version status', () => {
    expect(Object.keys(CRM_QUALITY_CONFIG_STATUS_KEY)).toEqual(['PUBLISHED', 'DRAFT', 'ARCHIVED']);
    expect(Object.keys(CRM_QUALITY_CONFIG_STATUS_TONE)).toEqual(Object.keys(CRM_QUALITY_CONFIG_STATUS_KEY));
    expect(CRM_QUALITY_CONFIG_STATUS_TONE.DRAFT).toBe('warning');
  });

  it('words every settings change, threshold and band colour', () => {
    expect(Object.keys(CRM_QUALITY_CHANGE_KIND_KEY)).toEqual(['CONFIG_DRAFT', 'CONFIG_PUBLISH', 'CONFIG_DISCARD']);
    // Every check that takes a threshold (THRESHOLD_CHECKS in the server's leadQuality.rules.ts) explains what it means.
    expect(Object.keys(CRM_QUALITY_THRESHOLD_HINT_KEY)).toEqual([
      'INSTAGRAM_FOLLOWERS_MIN',
      'INSTAGRAM_RECENT_POST_DAYS',
      'GOOGLE_REVIEWS_MIN',
      'INSTAGRAM_EVENT_POSTS',
      'INSTAGRAM_TICKETED_EVENTS',
      'INSTAGRAM_LOCAL_HASHTAGS',
      'INSTAGRAM_ENGAGEMENT_RATE',
      'INSTAGRAM_POSTING_CONSISTENCY',
      'INSTAGRAM_COLLABORATIONS',
    ]);
    expect(CRM_QUALITY_THRESHOLD_HINT_KEY.INSTAGRAM_ENGAGEMENT_RATE).toBe('crm.leadQualitySettings.thresholdEngagementRate');
    expect(Object.keys(CRM_QUALITY_BAND_TONE_KEY)).toEqual(['success', 'warning', 'error']);
  });
});
