import { describe, expect, it } from 'vitest';
import {
  CRM_APPROVAL_OUTCOME_KEY,
  CRM_APPROVAL_OUTCOME_TONE,
  CRM_CANDIDATE_ORIGIN_KEY,
  CRM_DECISION_NOTE_MAX,
  CRM_DISCOVERY_STATS,
  CRM_DISCOVERY_STATUS_KEY,
  CRM_DISCOVERY_STATUS_TONE,
  CRM_SOURCE_KIND_KEY,
  crmCandidateContacts,
  crmCandidateInstagram,
  crmCandidateItemNames,
  crmCandidatePoints,
  crmDiscoveryErrorKey,
  crmLabelOf,
} from '../src';

/** Lead Research words: one list for the portal and the CRM app, never a raw enum on screen. */

const t = (key: string) => `t:${key}`;

describe('lead research labels', () => {
  it('has a tone for every outcome and discovery status it has words for', () => {
    expect(Object.keys(CRM_APPROVAL_OUTCOME_TONE)).toEqual(Object.keys(CRM_APPROVAL_OUTCOME_KEY));
    expect(Object.keys(CRM_DISCOVERY_STATUS_TONE)).toEqual(Object.keys(CRM_DISCOVERY_STATUS_KEY));
    expect(Object.keys(CRM_CANDIDATE_ORIGIN_KEY)).toEqual(['DISCOVERY', 'MCP']);
    expect(CRM_DECISION_NOTE_MAX).toBe(300);
    expect(CRM_DISCOVERY_STATS.map((stat) => stat.key)).toEqual([
      'found',
      'saved',
      'qualifying',
      'duplicates',
      'already_queued',
      'refused',
    ]);
  });

  it('words a known value and keeps one this build does not know', () => {
    expect(crmLabelOf(t, CRM_SOURCE_KIND_KEY, 'WEB')).toBe('t:crm.leadResearch.sourceWeb');
    expect(crmLabelOf(t, CRM_SOURCE_KIND_KEY, 'LINKEDIN')).toBe('LINKEDIN');
    expect(crmLabelOf(t, CRM_SOURCE_KIND_KEY, null)).toBe('');
  });
});

describe('crmDiscoveryErrorKey', () => {
  it('names the two refusals with their own words and leaves the rest to the server', () => {
    expect(crmDiscoveryErrorKey('NOT_CONFIGURED')).toBe('crm.leadResearch.notConfiguredBody');
    expect(crmDiscoveryErrorKey('FORBIDDEN')).toBe('crm.leadResearch.cancelForbidden');
    expect(crmDiscoveryErrorKey('BAD_USER_INPUT')).toBeNull();
    expect(crmDiscoveryErrorKey(undefined)).toBeNull();
  });
});

describe('crmCandidatePoints', () => {
  it('keeps at most two decimals', () => {
    expect(crmCandidatePoints(12)).toBe('12');
    expect(crmCandidatePoints(12.345)).toBe('12.35');
  });
});

describe('crmCandidateItemNames', () => {
  it('names criteria and their items, and nothing for an unscored candidate', () => {
    const names = crmCandidateItemNames([
      { key: 'social', name: 'Social presence', items: [{ key: 'social_recent', name: 'Recent posts' }] },
    ]);
    expect(names.get('social')).toBe('Social presence');
    expect(names.get('social_recent')).toBe('Recent posts');
    expect(crmCandidateItemNames(null).size).toBe(0);
  });
});

describe('crmCandidateContacts', () => {
  it('shows the first phone and email and counts the others of both', () => {
    expect(crmCandidateContacts({ phones: ['1', '2', '3'], emails: ['a@b.in', 'c@d.in'] })).toEqual({
      phone: '1',
      email: 'a@b.in',
      more: 3,
    });
    expect(crmCandidateContacts({ phones: [], emails: [] })).toEqual({ phone: null, email: null, more: 0 });
  });
});

describe('crmCandidateInstagram', () => {
  it('prefers the profile link, reads as the handle, and copes with only one of them', () => {
    expect(crmCandidateInstagram({ instagram_handle: 'bgc', instagram_url: 'https://instagram.com/bgc' })).toEqual({
      label: '@bgc',
      href: 'https://instagram.com/bgc',
    });
    expect(crmCandidateInstagram({ instagram_handle: 'bgc', instagram_url: '' })).toEqual({
      label: '@bgc',
      href: 'https://www.instagram.com/bgc/',
    });
    expect(crmCandidateInstagram({ instagram_handle: '', instagram_url: 'https://instagram.com/x' })).toEqual({
      label: 'https://instagram.com/x',
      href: 'https://instagram.com/x',
    });
    expect(crmCandidateInstagram({})).toBeNull();
  });
});
