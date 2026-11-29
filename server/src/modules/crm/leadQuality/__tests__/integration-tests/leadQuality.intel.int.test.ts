jest.mock('@modules/crm/marketing/socialIntel/socialIntel.service', () => ({ lookupProfile: jest.fn() }));

import { prospectLeadService } from '@modules/crm/prospectLead/prospectLead.service';
import { lookupProfile } from '@modules/crm/marketing/socialIntel/socialIntel.service';
import { diagnostic } from '@modules/crm/marketing/socialIntel/socialIntel.errors';
import type { IntelLookup } from '@modules/crm/marketing/socialIntel/socialIntel.types';
import { LeadQualityConfigModel, LeadQualityEventModel, LeadQualityModel } from '../../leadQuality.model';
import { previewLeadQuality, previewLeadQualityBulk } from '../../leadQuality.preview';
import { leadQualityService } from '../../leadQuality.service';
import { leadQualityConfigService } from '../../leadQualityConfig.service';

/**
 * Verification Engine V2 on a real lead: Instagram evidence carries its
 * provenance; a temporary Meta failure keeps what was verified and says why;
 * a person's decision is never overwritten, only flagged when a check
 * disagrees; deep verification stores findings; previews write nothing.
 */

const agent = { id: 'crm-1', name: 'Asha' };
const read = lookupProfile as jest.Mock;
const DAY = 86_400_000;

function okLookup(): IntelLookup {
  const now = Date.now();
  return {
    username: 'lucknowtheatre',
    status: 'OK',
    profile: { ig_user_id: '17841', username: 'lucknowtheatre', name: 'Lucknow Theatre', biography: 'Plays and workshops in Lucknow', website: '', profile_picture_url: '', followers: 2939, follows: 310, media_count: 593 },
    media: [
      {
        id: 'm1',
        caption: 'Join us for our play this Saturday! Tickets ₹299 #lucknowtheatre',
        media_type: 'VIDEO',
        media_product_type: 'REELS',
        permalink: 'https://www.instagram.com/reel/own1/',
        timestamp: new Date(now - 2 * DAY).toISOString(),
        like_count: 120,
        comments_count: 9,
      },
      {
        id: 'm2',
        caption: 'Go watch the play hosted by @natya_lko',
        media_type: 'IMAGE',
        media_product_type: 'FEED',
        permalink: 'https://www.instagram.com/p/promo1/',
        timestamp: new Date(now - 6 * DAY).toISOString(),
        like_count: 80,
        comments_count: 4,
      },
    ],
    fields_unavailable: [],
    fetched_at: new Date(now).toISOString(),
    from_cache: false,
    stale: false,
    diagnostics: [],
    via_account: { handle: 'duncit', provider: 'FACEBOOK' },
  };
}

const rateLimited = (): IntelLookup => ({ ...okLookup(), status: 'UNAVAILABLE', profile: null, media: [], diagnostics: [diagnostic('RATE_LIMITED')] });

async function community(): Promise<string> {
  const lead = await prospectLeadService.create('COMMUNITY_LEAD', {
    community_name: 'Lucknow Theatre',
    community_type: 'Theatre',
    platform: 'Instagram',
    city: 'Lucknow',
    instagram_link: 'https://www.instagram.com/lucknowtheatre/',
    contacts: [{ name: 'Admin', mobile_number: '+919811177701' }],
  });
  return String(lead?.id);
}

const evidenceOf = async (id: string, key: string) => (await leadQualityService.details('COMMUNITY_LEAD', id)).evidence.find((e) => e.item_key === key);

beforeEach(() => {
  read.mockResolvedValue(okLookup());
});

describe('external verification', () => {
  it('stores Instagram evidence with its provider, method, figures and freshness', async () => {
    const id = await community();
    const outcome = await leadQualityService.score('COMMUNITY_LEAD', id, { trigger: 'RECALCULATE', external: true, actor: agent });
    // Authentic profile (10) + recent activity (5) + CRM uniqueness (5).
    expect(outcome.result.score).toBe(20);
    const profile = await evidenceOf(id, 'identity.authentic_profile');
    expect(profile).toMatchObject({ status: 'VERIFIED', via: 'SYSTEM', provider: 'INSTAGRAM_BUSINESS_DISCOVERY', method: 'API_METRIC', confidence: 'HIGH', config_version: 1 });
    expect(profile?.observed).toEqual(expect.arrayContaining([{ key: 'followers', value: '2939' }]));
    expect(profile?.expires_at).toEqual(expect.any(String));
    expect(await evidenceOf(id, 'recent_activity')).toMatchObject({ status: 'VERIFIED', source_url: 'https://www.instagram.com/reel/own1/', source_published_at: expect.any(String) });
  });

  it('keeps verified evidence and the score through a rate limit, and records why', async () => {
    const id = await community();
    await leadQualityService.score('COMMUNITY_LEAD', id, { trigger: 'RECALCULATE', external: true, actor: agent });
    read.mockResolvedValue(rateLimited());
    const outcome = await leadQualityService.score('COMMUNITY_LEAD', id, { trigger: 'RECALCULATE', external: true, actor: agent });
    expect(outcome.result.score).toBe(20);
    expect(outcome.skipped_checks).toEqual(expect.arrayContaining([expect.stringContaining('Earlier evidence is kept')]));
    expect(await evidenceOf(id, 'identity.authentic_profile')).toMatchObject({ status: 'VERIFIED' });
    const details = await leadQualityService.details('COMMUNITY_LEAD', id);
    expect(details.diagnostics).toEqual([expect.objectContaining({ code: 'RATE_LIMITED', retryable: true })]);
  });

  it('deep verification reads afresh with more posts and stores the findings', async () => {
    const id = await community();
    await leadQualityService.score('COMMUNITY_LEAD', id, { trigger: 'RECALCULATE', deep: true, actor: agent });
    expect(read).toHaveBeenCalledWith('lucknowtheatre', expect.objectContaining({ refresh: true, media_limit: 50 }));
    const details = await leadQualityService.details('COMMUNITY_LEAD', id);
    expect(details.intel_checked_at).toEqual(expect.any(String));
    expect(details.findings.map((f) => f.signal)).toEqual(expect.arrayContaining(['PROFILE', 'OWN_EVENTS', 'EVENT_PROMOTIONS', 'CITY']));
    expect(details.findings.find((f) => f.signal === 'OWN_EVENTS')).toMatchObject({ status: 'FOUND', source_urls: ['https://www.instagram.com/reel/own1/'] });
    expect(details.completeness_pct).toBeGreaterThan(0);
  });

  it('never overwrites a person’s decision; flags it when a settled check disagrees', async () => {
    const id = await community();
    await leadQualityService.recordEvidence('COMMUNITY_LEAD', id, [{ item_key: 'recent_activity', status: 'FAILED', evidence: 'Admin said they paused this year' }], agent, 'MANUAL');
    await leadQualityService.score('COMMUNITY_LEAD', id, { trigger: 'RECALCULATE', external: true, actor: agent });
    expect(await evidenceOf(id, 'recent_activity')).toMatchObject({ status: 'FAILED', via: 'MANUAL', method: 'MANUAL', conflict: expect.stringContaining('now says VERIFIED') });
    const details = await leadQualityService.details('COMMUNITY_LEAD', id);
    expect(details.diagnostics.map((d) => d.code)).toContain('CONFLICTING_EVIDENCE');
  });

  it('leaves the stored diagnostics alone on a plain recalculation', async () => {
    const id = await community();
    read.mockResolvedValue(rateLimited());
    await leadQualityService.score('COMMUNITY_LEAD', id, { trigger: 'RECALCULATE', external: true, actor: agent });
    await leadQualityService.score('COMMUNITY_LEAD', id, { trigger: 'RECALCULATE', actor: agent });
    expect((await leadQualityService.details('COMMUNITY_LEAD', id)).diagnostics).toHaveLength(1);
  });
});

describe('preview', () => {
  it('shows what a recheck would change without writing anything', async () => {
    const id = await community();
    const before = await LeadQualityModel.findOne({ entity_type: 'COMMUNITY_LEAD', lead_id: id }).lean();
    const events = await LeadQualityEventModel.countDocuments({ lead_id: id });
    const preview = await previewLeadQuality('COMMUNITY_LEAD', id, { external: true, actor: agent });
    expect(preview).toMatchObject({ uses_draft: false, score_delta: 15, after: expect.objectContaining({ score: 20 }) });
    expect(preview.changes.map((c) => [c.item_key, c.status_before, c.status_after])).toEqual(
      expect.arrayContaining([
        ['identity.authentic_profile', 'PENDING', 'VERIFIED'],
        ['recent_activity', 'PENDING', 'VERIFIED'],
      ])
    );
    const after = await LeadQualityModel.findOne({ entity_type: 'COMMUNITY_LEAD', lead_id: id }).lean();
    expect(after?.revision).toBe(before?.revision);
    expect(after?.score).toBe(5);
    expect(await LeadQualityEventModel.countDocuments({ lead_id: id })).toBe(events);
  });

  it('previews a draft model that turns on an Instagram check, without touching the published one', async () => {
    const id = await community();
    await leadQualityConfigService.draftFromVersion('COMMUNITY_LEAD', 1, agent);
    await LeadQualityConfigModel.updateOne({ lead_type: 'COMMUNITY_LEAD', status: 'DRAFT' }, { $set: { 'criteria.4.auto_check': 'INSTAGRAM_EVENT_POSTS', 'criteria.4.threshold': 1 } });
    const preview = await previewLeadQuality('COMMUNITY_LEAD', id, { external: true, use_draft: true, actor: agent });
    expect(preview.uses_draft).toBe(true);
    expect(preview.changes.find((c) => c.item_key === 'past_events')).toMatchObject({ status_after: 'VERIFIED', source_url: 'https://www.instagram.com/reel/own1/' });
    const published = await leadQualityConfigService.published('COMMUNITY_LEAD');
    expect(published.criteria[4]).toMatchObject({ key: 'past_events', auto_check: 'NONE' });
  });

  it('refuses a draft preview when there is no draft', async () => {
    const id = await community();
    await expect(previewLeadQuality('COMMUNITY_LEAD', id, { use_draft: true })).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
  });

  it('previews many leads from stored evidence and stored Instagram reads only', async () => {
    await community();
    await leadQualityConfigService.draftFromVersion('COMMUNITY_LEAD', 1, agent);
    await LeadQualityConfigModel.updateOne({ lead_type: 'COMMUNITY_LEAD', status: 'DRAFT' }, { $set: { 'criteria.4.auto_check': 'INSTAGRAM_EVENT_POSTS', 'criteria.4.threshold': 1 } });
    const bulk = await previewLeadQualityBulk('COMMUNITY_LEAD', { use_draft: true });
    expect(read).toHaveBeenCalledWith('lucknowtheatre', expect.objectContaining({ cache_only: true }));
    // Stored: uniqueness (5). Draft from the stored read: + authentic profile (10) + recent activity (5) + past events (10).
    expect(bulk).toMatchObject({ uses_draft: true, leads_checked: 1, leads_with_instagram_reads: 1, higher: 1, lower: 0, average_before: 5, average_after: 30 });
    expect(bulk.top_changes).toEqual([expect.objectContaining({ lead_name: 'Lucknow Theatre', score_before: 5, score_after: 30 })]);
  });
});
