import { Types } from 'mongoose';
import type { CompetitorBusinessDoc, CompetitorDoc, CompetitorItemDoc, CompetitorSourceDoc } from '../../competitor.model';
import type { CompetitorAnalysisDoc, CompetitorCandidateDoc, CompetitorSearchDoc, CompetitorSuggestionDoc } from '../../competitor.results.model';
import { DIMENSIONS, metricsOf } from '../../competitor.types';
import { analysisView, businessView, candidateView, competitorView, iso, itemView, searchView, sourceView, suggestionView } from '../../competitor.view';

/** Stored rows as the API answers them: a row saved with only what it must hold still fills every field. */

const _id = new Types.ObjectId();
const id = String(_id);
const WHEN = new Date('2026-12-01T06:00:00Z');
const soon = () => new Date(Date.now() + 60_000);

it('writes a date as text, and none as null', () => {
  expect(iso(WHEN)).toBe('2026-12-01T06:00:00.000Z');
  expect(iso('2026-12-01')).toBe('2026-12-01T00:00:00.000Z');
  expect(iso(null)).toBeNull();
  expect(iso(undefined)).toBeNull();
});

describe('a business', () => {
  it('with only a name fills everything', () => {
    expect(businessView({ _id, name: 'Pods' } as CompetitorBusinessDoc)).toEqual({
      id,
      name: 'Pods',
      description: '',
      keywords: [],
      cities: [],
      weights: null,
      is_active: true,
      syncing: false,
      comparing: false,
      analysis_error: '',
      last_synced_at: null,
      last_analysis_at: null,
      next_analysis_at: null,
    });
  });

  it('says what is running, and lists its weights in order', () => {
    const view = businessView({ _id, name: 'Pods', is_active: false, weights: { WEB: 40, REACH: 60 }, sync_lock_until: soon(), analysis_lock_until: soon(), last_synced_at: WHEN } as unknown as CompetitorBusinessDoc);
    expect(view).toMatchObject({ is_active: false, syncing: true, comparing: true, last_synced_at: WHEN.toISOString() });
    expect(view.weights?.map(({ key }) => key)).toEqual([...DIMENSIONS]);
    expect(view.weights?.filter(({ weight }) => weight > 0)).toEqual([
      { key: 'REACH', weight: 60 },
      { key: 'WEB', weight: 40 },
    ]);
  });
});

describe('a competitor', () => {
  it('with only a name fills everything', () => {
    expect(competitorView({ _id, name: 'Misfits' } as CompetitorDoc)).toEqual({
      id,
      name: 'Misfits',
      description: '',
      notes: '',
      city: '',
      logo_url: '',
      business_ids: [],
      status: 'ACTIVE',
      origin: 'MANUAL',
      context: null,
      context_error: '',
      source_count: 0,
      failing_sources: 0,
      last_score: null,
      syncing: false,
      last_synced_at: null,
      created_at: null,
    });
  });

  it('has its context once one was written, every part filled', () => {
    expect(competitorView({ _id, name: 'Misfits', context: { summary: 'They play.' } } as CompetitorDoc).context).toEqual({
      summary: 'They play.',
      positioning: '',
      audience: '',
      offers: [],
      pricing: '',
      content_themes: [],
      tone: '',
      strengths: [],
      weaknesses: [],
      recent_moves: [],
      updated_at: null,
    });
    expect(competitorView({ _id, name: 'Misfits', context: { summary: '' } } as CompetitorDoc).context).toBeNull();
  });

  it('keeps a score of zero', () => {
    expect(competitorView({ _id, name: 'Misfits', last_score: 0, sync_lock_until: soon() } as CompetitorDoc)).toMatchObject({ last_score: 0, syncing: true });
  });
});

describe('a source', () => {
  it('with only what it must hold fills everything', () => {
    expect(sourceView({ _id, owner: 'OWN', owner_id: 'b1', kind: 'WEBSITE' } as CompetitorSourceDoc)).toEqual({
      id,
      owner: 'OWN',
      owner_id: 'b1',
      kind: 'WEBSITE',
      url: '',
      handle: '',
      label: '',
      origin: 'MANUAL',
      is_active: true,
      status: 'NEW',
      read_by: null,
      message: '',
      profile: { name: '', bio: '', picture_url: '', website: '' },
      metrics: metricsOf(),
      checks: [],
      last_synced_at: null,
      next_sync_at: null,
    });
  });

  it('lists its checks, each passed or not', () => {
    const view = sourceView({ _id, facts: { https: true, blog: false, odd: 'yes' }, profile: { name: 'Misfits' }, metrics: { followers: 5 } } as unknown as CompetitorSourceDoc);
    expect(view.checks).toEqual([
      { key: 'https', passed: true },
      { key: 'blog', passed: false },
      { key: 'odd', passed: false },
    ]);
    expect(view).toMatchObject({ profile: { name: 'Misfits', bio: '' }, metrics: { followers: 5, rating: null } });
  });
});

it('answers an item with whose it is, and a count of zero as zero', () => {
  const doc = { _id, owner: 'COMPETITOR', owner_id: 'c1', source_kind: 'X', kind: 'POST', likes: 0 } as CompetitorItemDoc;
  expect(itemView(doc, 'Misfits')).toEqual({
    id,
    owner: 'COMPETITOR',
    owner_id: 'c1',
    owner_name: 'Misfits',
    source_kind: 'X',
    kind: 'POST',
    title: '',
    text: '',
    url: '',
    media_type: '',
    published_at: null,
    likes: 0,
    comments: null,
    views: null,
    hashtags: [],
    first_seen_at: null,
  });
});

describe('a comparison', () => {
  it('with only its business fills everything', () => {
    expect(analysisView({ _id, business_id: 'b1' } as CompetitorAnalysisDoc)).toEqual({
      id,
      business_id: 'b1',
      headline: '',
      summary: '',
      points: [],
      strengths: [],
      weaknesses: [],
      opportunities: [],
      threats: [],
      own_score: null,
      scores: [],
      suggestion_count: 0,
      run_id: '',
      created_at: null,
    });
  });

  it('fills each point and score it holds', () => {
    const view = analysisView({ _id, business_id: 'b1', points: [{}, { title: 'Reels', evidence: [{ label: 'A' }, { url: 'https://a.in' }] }], scores: [{}, { owner_id: 'c1', name: 'Misfits', overall: 0 }] } as unknown as CompetitorAnalysisDoc);
    expect(view.points[0]).toEqual({ area: 'OTHER', title: '', competitors_do: '', we_do: '', gap: '', recommendation: '', impact: 'MEDIUM', competitor_ids: [], evidence: [] });
    expect(view.points[1]?.evidence).toEqual([
      { label: 'A', url: '' },
      { label: '', url: 'https://a.in' },
    ]);
    expect(view.scores).toEqual([
      { owner_id: '', name: '', overall: null },
      { owner_id: 'c1', name: 'Misfits', overall: 0 },
    ]);
  });
});

it('answers a suggestion with its names, unassigned as nobody', () => {
  const doc = { _id, business_id: 'b1', title: 'Post reels' } as CompetitorSuggestionDoc;
  expect(suggestionView(doc, { business: 'Pods', competitors: ['Misfits'], assignee: '' })).toEqual({
    id,
    business_id: 'b1',
    business_name: 'Pods',
    title: 'Post reels',
    detail: '',
    why: '',
    area: 'OTHER',
    impact: 'MEDIUM',
    effort: 'MEDIUM',
    status: 'NEW',
    origin: 'FOUND',
    competitor_ids: [],
    competitor_names: ['Misfits'],
    evidence: [],
    assignee_id: null,
    assignee_name: '',
    due_at: null,
    note: '',
    times_suggested: 1,
    last_suggested_at: null,
    done_at: null,
    created_at: null,
  });
  expect(suggestionView({ ...doc, assignee_id: 'u1' }, { business: '', competitors: [], assignee: 'Asha' })).toMatchObject({ assignee_id: 'u1', assignee_name: 'Asha' });
});

it('answers a search result, and one that became a competitor', () => {
  expect(candidateView({ _id, business_id: 'b1', name: 'Misfits' } as CompetitorCandidateDoc)).toEqual({ id, business_id: 'b1', name: 'Misfits', website: '', links: [], city: '', why: '', fit_score: null, snippet: '', status: 'NEW', competitor_id: null, created_at: null });
  expect(candidateView({ _id, competitor_id: 'c1', fit_score: 0 } as CompetitorCandidateDoc)).toMatchObject({ competitor_id: 'c1', fit_score: 0 });
});

it('answers a search as it stands', () => {
  expect(searchView({ _id, business_id: 'b1', status: 'RUNNING' } as CompetitorSearchDoc)).toEqual({ id, business_id: 'b1', brief: '', queries: [], status: 'RUNNING', found: 0, added: 0, error: '', created_at: null, finished_at: null });
});
