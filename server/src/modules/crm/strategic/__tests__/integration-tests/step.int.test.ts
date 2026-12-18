import {
  aiAnswers, at, backgroundOf, candidate, clayWorld, configOf, connection, entity, hostLead, jobAt, listing, outside, placed, quietWorld, readEntity, readJob, relation, routesAnswer, runResearch, step, strategicOn, switchFlag,
} from '../fixtures.upper';
import { Types } from 'mongoose';
import { CategoryModel } from '@modules/pods/category/category.model';
import { HostLeadModel } from '@modules/crm/crm/crm.model';
import { STRATEGIC_CRM_FLAG } from '../../strategic.constants';
import { StrategicEntityModel, StrategicEvidenceModel, StrategicJobModel, StrategicRelationModel, type StrategicJobDoc } from '../../strategic.model';
import { addRoutes, finishResearch, strategicResearchStep } from '../../strategic.step';

beforeEach(async () => {
  quietWorld();
  await strategicOn();
});

const messages = (job: StrategicJobDoc) => job.notes.map((note) => `${note.source}: ${note.message}`);
const where = (job: StrategicJobDoc) => [job.phase, job.cursor, job.status];

describe('a research from start to finish', () => {
  it('finds, proves, adds and scores a new host, and closes both jobs', async () => {
    clayWorld();
    routesAnswer(1500, '412s');
    const anchor = await placed('VENUE', 'The Barn', 0, { topics: ['pottery'] });

    const done = await runResearch(await jobAt(anchor, 'LOCATE', { config: configOf({ targets: ['HOST'] }) }));

    expect(where(done)).toEqual(['DONE', 0, 'COMPLETED']);
    expect(done.stats).toMatchObject({ searches: 2, verified: 1, crm_created: 1, connections: 1 });
    const [host, ...others] = (await StrategicEntityModel.find({ entity_type: 'HOST' }).lean()) as unknown as Array<{ _id: unknown }>;
    expect(others).toEqual([]);
    const link = await relation(anchor, host);
    expect(link).toMatchObject({ distance_km: 1, approximate: true, job_ids: [String(done._id)], driving: { distance_km: 1.5, minutes: 7 }, walking: { distance_km: 1.5, minutes: 7 } });
    expect(link.a_to_b?.score).toBeGreaterThan(0);
    expect(link.b_to_a?.score).toBeGreaterThan(0);
    expect(await readEntity(anchor)).toMatchObject({ research_status: 'COMPLETED', connections: 1, last_job_id: String(done._id) });
    expect((await readEntity(anchor)).last_researched_at).not.toBeNull();
    expect((await backgroundOf(done)).succeeded).toBe(100);
  });

  it('makes no second lead, entity or connection when the same research runs twice', async () => {
    clayWorld();
    const anchor = await placed('VENUE', 'The Barn', 0);
    const counts = async () => [await HostLeadModel.countDocuments(), await StrategicEntityModel.countDocuments(), await StrategicRelationModel.countDocuments()];
    const config = configOf({ targets: ['HOST'] });

    await runResearch(await jobAt(anchor, 'LOCATE', { config }));
    const once = await counts();
    const again = await runResearch(await jobAt(anchor, 'LOCATE', { config }));

    expect(once).toEqual([1, 2, 1]);
    expect(again.status).toBe('COMPLETED');
    await expect(counts()).resolves.toEqual(once);
    expect(again.stats).toMatchObject({ crm_created: 0, connections: 1 });
  });

  it('can be run from any result next, and the connection is seen from both sides', async () => {
    clayWorld();
    const venue = await placed('VENUE', 'The Barn', 0, { onboarding_status: 'ONBOARDED' });
    const first = await runResearch(await jobAt(venue, 'LOCATE', { config: configOf({ targets: ['HOST'] }) }));
    const host = (await StrategicEntityModel.findOne({ entity_type: 'HOST' }).lean()) as unknown as typeof venue;
    const before = await relation(venue, host);

    const second = await runResearch(await jobAt(host, 'LOCATE', { config: configOf({ targets: ['VENUE'], include_new: false }) }));

    expect(second.status).toBe('COMPLETED');
    const after = await relation(host, venue);
    expect(after._id).toEqual(before._id);
    expect(after.job_ids).toEqual([String(first._id), String(second._id)]);
    expect((await readEntity(host)).connections).toBe(1);
  });

  it('refreshes one result without looking for anybody else', async () => {
    clayWorld();
    const [anchor, host, other] = [await placed('VENUE', 'The Barn', 0), await placed('HOST', 'Clay Studio', 1), await placed('HOST', 'Ravi', 2)];
    await connection(anchor, host);
    await connection(anchor, other);
    const done = await runResearch(await jobAt(anchor, 'LOCATE', { config: { ...configOf(), only_entity_id: String(host._id) } }));
    expect(done).toMatchObject({ status: 'COMPLETED', stats: { searches: 0, connections: 1 } });
    expect((await relation(anchor, host)).a_to_b).not.toBeNull();
    expect((await relation(anchor, other)).a_to_b).toBeNull();
    expect((await readEntity(host)).enriched_at).not.toBeNull();
    expect((await readEntity(other)).enriched_at).toBeNull();
  });
});

describe('a step', () => {
  it('does nothing once the research was cancelled', async () => {
    const job = await jobAt(await placed('VENUE', 'The Barn', 0), 'PLAN');
    await expect(finishResearch(job, 'CANCELLED')).resolves.toBe(true);
    await expect(strategicResearchStep(await backgroundOf(job))).resolves.toBe(false);
    expect((await readJob(job._id)).phase).toBe('PLAN');
    await expect(finishResearch(job, 'COMPLETED')).resolves.toBe(false);
    expect((await readJob(job._id)).status).toBe('CANCELLED');
  });

  it('fails the research when the anchor cannot be placed, saying what to do', async () => {
    const anchor = await entity('HOST', 'Meera', { city: '', area: '' });
    const job = await jobAt(anchor, 'LOCATE');
    await expect(strategicResearchStep(await backgroundOf(job))).rejects.toThrow('No address, listing, event venue or area could be confirmed for Meera.');
    expect(await readJob(job._id)).toMatchObject({ status: 'FAILED', phase: 'LOCATE', error_message: expect.stringContaining('then retry') });
    expect(await readEntity(anchor)).toMatchObject({ research_status: 'FAILED', last_researched_at: null });
  });

  it('carries sources that refused into the notes and goes on with the next', async () => {
    outside.places.mockRejectedValue(new Error('Serper quota is spent'));
    outside.area.mockImplementation(async (_city, zone) => (zone ? at(1) : at(8)));
    const job = await step(await jobAt(await entity('VENUE', 'The Barn'), 'LOCATE'));
    expect(where(job)).toEqual(['INTERNAL', 0, 'RUNNING']);
    expect(messages(job)).toContain('LOCATION: Serper quota is spent');
  });
});

describe('planning the searches', () => {
  const planned = async (over: Record<string, unknown> = {}) => step(await jobAt(await placed('VENUE', 'The Barn', 0, { category: 'Cafe', topics: ['pottery'] }), 'PLAN', { config: configOf({ targets: ['HOST', 'VENUE'], ...over }) }));

  it('skips public search when only known records were asked for', async () => {
    const job = await planned({ include_new: false });
    expect(where(job)).toEqual(['SYNC', 0, 'RUNNING']);
    expect(job.notes).toEqual([]);
  });

  it('skips it with a note when the search key is missing', async () => {
    const job = await planned();
    expect(job.phase).toBe('SYNC');
    expect(messages(job)).toEqual([expect.stringContaining('SEARCH: Public search needs the Serper API key')]);
  });

  it("plans from the anchor's own words, sharing the searches between the targets", async () => {
    outside.serperReady.mockResolvedValue(true);
    aiAnswers({ queries: Array.from({ length: 6 }, (_, index) => `idea ${index}`) });
    const job = await planned();
    expect(job.phase).toBe('DISCOVER');
    expect(job.tasks.filter((task) => task.target === 'HOST')).toHaveLength(7);
    expect(job.tasks).toHaveLength(14);
    expect(outside.ai.mock.calls[0][0].variables?.request).toContain('Category: Cafe, pottery');
  });

  it('plans from the categories that were asked for, and says when the AI could not help', async () => {
    const pottery = await CategoryModel.create({ name: 'Pottery', slug: 'pottery', level: 'SUPER' });
    outside.serperReady.mockResolvedValue(true);
    outside.ai.mockRejectedValue(new Error('no AI key'));
    const job = await planned({ category_ids: [String(pottery._id)], targets: ['HOST'] });
    expect(job.tasks.map((task) => task.query)).toEqual(Array(2).fill('Pottery Indiranagar Bengaluru classes and workshops'));
    expect(messages(job)).toEqual([expect.stringContaining('PLAN: AI search plan unavailable (no AI key)')]);
  });

  it('without the AI still searches for each type in its own words, so no type claims what another should find', async () => {
    outside.serperReady.mockResolvedValue(true);
    outside.ai.mockRejectedValue(new Error('no AI key'));
    const { tasks } = await planned({ targets: ['HOST', 'VENUE', 'COMMUNITY'] });
    const endings = { HOST: 'classes and workshops', VENUE: 'event venue', COMMUNITY: 'community club' };
    expect(new Set(tasks.map((task) => task.target))).toEqual(new Set(Object.keys(endings)));
    for (const { target, query } of tasks) expect(query.endsWith(` ${endings[target]}`)).toBe(true);
  });
});

describe('searching', () => {
  const task = { target: 'VENUE', source: 'GOOGLE_MAPS', query: 'cafe Bengaluru', attempts: 0 };

  it('tries a search that failed once more at the end, then lets it go', async () => {
    outside.places.mockRejectedValue(new Error('HTTP 503'));
    let job = await step(await jobAt(await placed('VENUE', 'The Barn', 0), 'DISCOVER', { tasks: [task] }));
    expect(where(job)).toEqual(['DISCOVER', 1, 'RUNNING']);
    expect(job.tasks.map((row) => row.attempts)).toEqual([0, 1]);
    expect(messages(job)).toEqual(['GOOGLE_MAPS: "cafe Bengaluru": HTTP 503 (will be tried once more)']);
    job = await step(job);
    expect(job.tasks).toHaveLength(2);
    expect(messages(job)[1]).toBe('GOOGLE_MAPS: "cafe Bengaluru": HTTP 503');
    expect((await step(job)).phase).toBe('SYNC');
  });

  it('queues what it found for the CRM, with the notes of what it could not use', async () => {
    outside.places.mockResolvedValue([listing('Loft Cafe', { phone: '080 4000 1000' }), listing('Far Cafe', at(30)), listing('X')]);
    const job = await step(await jobAt(await placed('VENUE', 'The Barn', 0), 'DISCOVER', { tasks: [task] }));
    const found = await StrategicEntityModel.findOne({ name: 'Loft Cafe' }).lean();
    expect(job.queue).toEqual([String(found?._id)]);
    expect(job.stats).toMatchObject({ searches: 1, discovered: 3, outside_radius: 1 });
    expect(messages(job)).toEqual([expect.stringMatching(/^GOOGLE_MAPS: X: /)]);
  });
});

describe('adding to the CRM', () => {
  it('leaves everybody pending while the CRM sync switch is off', async () => {
    await switchFlag(STRATEGIC_CRM_FLAG, false);
    const anchor = await placed('VENUE', 'The Barn', 0);
    const job = await step(await jobAt(anchor, 'SYNC', { queue: ['a', 'b', 'c'], cursor: 1 }));
    expect(where(job)).toEqual(['ENRICH', 0, 'RUNNING']);
    expect(job.stats?.pending).toBe(2);
    expect(messages(job)).toEqual([expect.stringContaining('CRM: Adding to the CRM is switched off')]);
  });

  it('counts the unqualified as pending and the known as duplicates, and passes over a deleted one', async () => {
    const anchor = await placed('VENUE', 'The Barn', 0);
    const known = await entity('HOST', 'Meera', { lead_id: await hostLead('Meera') });
    const unproven = await entity('HOST', 'Clay', { candidate_id: String((await candidate('Clay'))._id) });
    const queue = [String(new Types.ObjectId()), String(known._id), String(unproven._id)];
    const job = await runResearch(await jobAt(anchor, 'SYNC', { queue }), (now) => now.phase === 'ENRICH');
    expect(job.stats).toMatchObject({ duplicates: 1, pending: 1, crm_created: 0 });
  });
});

describe('reading about the results', () => {
  const FACTS = { facts: [{ field: 'avg_ticket_price', value: '899', source: 'S1', quote: 'Tickets 899 per person' }], events: [{ title: 'Clay night', date: '', verdict: 'HAPPENED', source: 'S1', quote: 'Clay night was a lovely evening' }] };
  const PAGE = { title: 'Meera pottery', link: 'https://events.in/meera', snippet: 'Meera. Clay night was a lovely evening. Tickets 899 per person' };

  it('keeps proven facts with their page, fills the lead, and leaves the recently read alone', async () => {
    outside.serperReady.mockResolvedValue(true);
    outside.web.mockResolvedValue([PAGE]);
    aiAnswers({ facts: FACTS });
    const anchor = await placed('VENUE', 'The Barn', 0);
    const lead_id = await hostLead('Meera');
    const [host, recent] = [await placed('HOST', 'Meera', 1, { lead_id }), await placed('HOST', 'Ravi', 2, { enriched_at: new Date() })];
    const started = await jobAt(anchor, 'ENRICH');
    for (const target of [host, recent]) await connection(anchor, target, 1, String(started._id));

    const job = await runResearch(started, (now) => now.phase === 'ROUTE');

    expect(job.stats?.crm_enriched).toBe(1);
    expect(outside.web).toHaveBeenCalledTimes(1);
    expect((await readEntity(host)).facts).toMatchObject({ avg_ticket_price: 899, events: [{ title: 'Clay night', state: 'COMPLETED' }] });
    expect(await StrategicEvidenceModel.find({ entity_id: String(host._id) }).distinct('source_url')).toEqual(['https://events.in/meera']);
    expect((await HostLeadModel.findById(lead_id).lean())?.previous_events_hosted).toBe(true);
  });

  it('reads the Instagram bio too, and says when the AI did not answer', async () => {
    clayWorld();
    outside.serperReady.mockResolvedValue(false);
    const anchor = await placed('VENUE', 'The Barn', 0);
    const found = await candidate('Clay Studio', { instagram_handle: 'claystudio' });
    const started = await jobAt(anchor, 'ENRICH');
    await connection(anchor, await placed('HOST', 'Clay Studio', 1, { candidate_id: String(found._id) }), 1, String(started._id));
    outside.ai.mockRejectedValue(new Error('AI is busy'));
    expect(messages(await step(started))).toEqual(['AI: The AI reader did not answer (AI is busy).']);
    expect(outside.ai.mock.calls[0][0].variables?.sources).toContain('[INSTAGRAM] https://www.instagram.com/claystudio/');
    expect(outside.web).not.toHaveBeenCalled();
  });

  it('adds nothing to a lead that needed nothing, reading its candidate for contacts', async () => {
    const anchor = await placed('VENUE', 'The Barn', 0);
    const found = await candidate('Meera');
    const started = await jobAt(anchor, 'ENRICH');
    await connection(anchor, await placed('HOST', 'Meera', 1, { lead_id: await hostLead('Meera'), candidate_id: String(found._id) }), 1, String(started._id));
    const job = await step(started);
    expect(job.stats?.crm_enriched).toBe(0);
    expect(job.notes).toEqual([]);
  });

  it('notes one that failed, skips one that is gone, and goes on', async () => {
    outside.instagram.mockRejectedValue(new Error('token expired'));
    const anchor = await placed('VENUE', 'The Barn', 0);
    const found = await candidate('Clay Studio', { instagram_handle: 'claystudio' });
    const broken = await placed('HOST', 'Clay Studio', 1, { candidate_id: String(found._id) });
    const job = await runResearch(await jobAt(anchor, 'ENRICH', { cursor: 1, queue: ['skipped', String(new Types.ObjectId()), String(broken._id)] }), (now) => now.phase === 'ROUTE');
    expect(job.status).toBe('RUNNING');
    expect(messages(job)).toEqual(['ENRICH: Clay Studio: token expired']);
  });
});

describe('routes', () => {
  it('are asked once per pair and mode, and never on foot beyond six kilometres', async () => {
    routesAnswer(6500, '900s');
    const anchor = await placed('VENUE', 'The Barn', 0);
    const [near, far, nowhere] = [await placed('HOST', 'Meera', 1), await placed('HOST', 'Ravi', 6.1), await entity('HOST', 'Asha')];
    await connection(anchor, near, 1);
    await connection(anchor, far, 6.1);
    await connection(anchor, nowhere, null);
    const ids = [near, far, nowhere].map((row) => String(row._id));

    await expect(addRoutes(anchor, ids)).resolves.toEqual([]);
    expect((await relation(anchor, near)).walking).toMatchObject({ distance_km: 6.5, minutes: 15 });
    expect((await relation(anchor, far)).walking).toBeNull();
    expect((await relation(anchor, far)).driving).toMatchObject({ minutes: 15 });
    expect((await relation(anchor, nowhere)).driving).toBeNull();

    outside.routes.mockClear();
    await expect(addRoutes(anchor, ids)).resolves.toEqual([]);
    expect(outside.routes).not.toHaveBeenCalled();
  });

  it('leave a pair empty when Google knows no way, or when the anchor has no pin', async () => {
    outside.env.mockResolvedValue('maps-key');
    outside.routes.mockResolvedValue({ ok: true, json: async () => [{ condition: 'ROUTE_NOT_FOUND' }] } as never);
    const [anchor, host] = [await placed('VENUE', 'The Barn', 0), await placed('HOST', 'Meera', 1)];
    await connection(anchor, host);
    await expect(addRoutes(anchor, [String(host._id)])).resolves.toEqual([]);
    expect((await relation(anchor, host)).driving).toBeNull();

    outside.routes.mockClear();
    await expect(addRoutes({ ...anchor, geo: undefined } as typeof anchor, [String(host._id)])).resolves.toEqual([]);
    expect(outside.routes).not.toHaveBeenCalled();
  });

  it('stop after the first refusal, with one note, and the research goes on to scoring', async () => {
    outside.env.mockResolvedValue('');
    const [anchor, host] = [await placed('VENUE', 'The Barn', 0), await placed('HOST', 'Meera', 1)];
    const started = await jobAt(anchor, 'ROUTE');
    await connection(anchor, host, 1, String(started._id));
    const job = await step(started);
    expect(where(job)).toEqual(['SCORE', 0, 'RUNNING']);
    expect(messages(job)).toEqual(['ROUTES: The Google Maps key is not set in the Tech portal.']);
  });
});

describe('scoring the results', () => {
  it('keeps as results only the kinds and scores asked for, nearest first; the connections stay', async () => {
    const anchor = await placed('VENUE', 'The Barn', 0);
    const started = await jobAt(anchor, 'SCORE', { config: configOf({ targets: ['HOST'], include_crm: false, include_onboarded: true, include_new: true, min_quality_score: 50 }) });
    const job_id = String(started._id);
    const partner = await placed('HOST', 'Partner', 2, { onboarding_status: 'ONBOARDED', quality_score: 80 });
    const lead = await placed('HOST', 'Lead', 1, { lead_id: await hostLead('Lead'), quality_score: 80 });
    const added = await placed('HOST', 'Added', 3, { lead_id: await hostLead('Added'), added_job_id: job_id, quality_score: 50 });
    const weak = await entity('HOST', 'Weak', { quality_score: 49 });
    const unplaced = await entity('HOST', 'Unplaced', { quality_score: 90 });
    for (const [target, km] of [[weak, null], [added, 3], [partner, 2], [lead, 1], [unplaced, null]] as const) await connection(anchor, target, km, job_id);

    const scoredOnce = await step(started);
    expect(scoredOnce.queue.slice(0, 3)).toEqual([lead, partner, added].map((row) => String(row._id)));
    const done = await runResearch(scoredOnce);

    expect(done.stats?.connections).toBe(3);
    const results = await StrategicRelationModel.find({ job_ids: job_id }).lean();
    const shown = results.map((row) => (row.a_id === String(anchor._id) ? row.b_id : row.a_id));
    expect(new Set(shown)).toEqual(new Set([partner, added, unplaced].map((row) => String(row._id))));
    expect((await relation(anchor, lead)).a_to_b).not.toBeNull();
    expect((await readEntity(anchor)).connections).toBe(5);
  });

  it('leaves partners out when they were not asked for, and passes over a target that is gone', async () => {
    const anchor = await placed('VENUE', 'The Barn', 0);
    const started = await jobAt(anchor, 'SCORE', { config: configOf({ include_onboarded: false }) });
    const [partner, gone] = [await placed('HOST', 'Partner', 2, { onboarding_status: 'ONBOARDED' }), await placed('HOST', 'Gone', 1)];
    for (const target of [partner, gone]) await connection(anchor, target, 1, String(started._id));
    await StrategicEntityModel.deleteOne({ _id: gone._id });
    const done = await runResearch(started);
    expect(done).toMatchObject({ status: 'COMPLETED', stats: { connections: 0 } });
    expect((await relation(anchor, partner)).job_ids).toEqual([]);
  });
});

describe('who a research acts for', () => {
  it('works without a recorded starter, as older rows have none', async () => {
    const anchor = await placed('VENUE', 'The Barn', 0);
    const job = await jobAt(anchor, 'SYNC', { queue: [String((await entity('HOST', 'Meera', { lead_id: await hostLead('Meera') }))._id)] });
    await StrategicJobModel.collection.updateOne({ _id: job._id as Types.ObjectId }, { $unset: { requested_by: 1, stats: 1 } });
    expect((await step(job)).stats?.duplicates).toBe(1);
  });
});
