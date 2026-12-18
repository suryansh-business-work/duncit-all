import { cityViewer, community, connection, entity, host, jobAt, placed, quietWorld, readJob, scored, venue, viewer } from '../fixtures.upper';
import { Types } from 'mongoose';
import { BackgroundJobModel } from '@modules/platform/backgroundJob/backgroundJob.model';
import type { TableFilterInput } from '@utils/table-query';
import { CRM_STATUSES, ONBOARDING_STATUSES } from '../../strategic.constants';
import { pairOf } from '../../strategic.entities';
import { StrategicEntityModel, StrategicEvidenceModel, StrategicRelationModel, type StrategicEntityDoc } from '../../strategic.model';
import { allResults, anchorsTable, mapNetwork, resultRows, resultsTable } from '../../strategic.tables';
import { crmStatusOf } from '../../strategic.profile';

beforeEach(quietWorld);

const JOB = 'job-1';
const newId = () => String(new Types.ObjectId());
const names = (rows: ReadonlyArray<{ name: string }>) => rows.map((row) => row.name);

describe('the anchors', () => {
  it('lists onboarded and part-onboarded partners of one type, straight from their own records', async () => {
    await host('Meera', { full_name: 'Meera' });
    await host('Ravi', { status: 'SUBMITTED' });
    await host('Gone', { status: 'REJECTED' });
    await venue('The Barn');
    await community('Runners');
    const hosts = await anchorsTable('HOST', null, viewer());
    expect(hosts).toMatchObject({ total: 2, page: 1, page_size: 25 });
    expect(hosts.rows.map((row) => [row.name, row.onboarding_status])).toEqual([['Meera', 'ONBOARDED'], ['Ravi', 'IN_PROGRESS']]);
    expect((await anchorsTable('COMMUNITY', undefined, viewer())).rows).toMatchObject([{ name: 'Runners', city: 'Bengaluru' }]);
  });

  it('searches, filters, sorts and pages in the database', async () => {
    await venue('Attic', { city: 'Pune', locality: 'Baner' });
    await venue('Barn');
    await venue('Cellar');
    const ask = (query: Parameters<typeof anchorsTable>[1]) => anchorsTable('VENUE', query, viewer());
    expect(names((await ask({ search: 'baner' })).rows)).toEqual(['Attic']);
    expect(names((await ask({ filters: [{ field: 'city', op: 'eq', value: 'Bengaluru' }], sort_by: 'name', sort_dir: 'desc' })).rows)).toEqual(['Cellar', 'Barn']);
    const second = await ask({ page: 2, page_size: 2 });
    expect([names(second.rows), second.total]).toEqual([['Cellar'], 3]);
  });

  it('shows a city admin their own city only, however it is written', async () => {
    await venue('Attic', { city: 'Pune' });
    await venue('Barn', { city: 'BENGALURU' });
    expect(names((await anchorsTable('VENUE', null, cityViewer(' Bengaluru '))).rows)).toEqual(['Barn']);
    // The city is matched as text, never as a pattern.
    expect((await anchorsTable('VENUE', null, cityViewer('.*'))).total).toBe(0);
  });

  it('closes stranded researches first, so no anchor shows one that is not running', async () => {
    const job = await jobAt(await placed('VENUE', 'The Barn', 0, { onboarding_status: 'ONBOARDED' }), 'PLAN');
    await BackgroundJobModel.deleteOne({ _id: job.background_job_id });
    await anchorsTable('VENUE', null, viewer());
    expect((await readJob(job._id)).status).toBe('FAILED');
  });
});

describe('the results around an anchor', () => {
  /** Three results: near and good, far and better, and one nobody could place. */
  async function around() {
    const anchor = await placed('VENUE', 'The Barn', 0);
    const meera = await placed('HOST', 'Meera', 1, { category: 'Pottery', topics: ['clay'], quality_score: 70 });
    const ravi = await placed('HOST', 'Ravi', 4, { category: 'Music', quality_score: 90, city: 'Pune' });
    const runners = await entity('COMMUNITY', 'Runners', { category: 'Sport' });
    await connection(anchor, meera, 1, JOB, { ...scored(anchor, meera, 60), driving: { distance_km: 2, minutes: 9, at: new Date() } });
    await connection(anchor, ravi, 4, JOB, scored(anchor, ravi, 80));
    await connection(anchor, runners, null, null);
    return { anchor, id: String(anchor._id), meera, ravi, runners };
  }

  it('shows everything known about each, best match first', async () => {
    const { id, meera } = await around();
    await StrategicEvidenceModel.create({ entity_id: String(meera._id), field: 'avg_ticket_price', value: '899', quote: 'Tickets 899', source_url: 'https://events.in/meera', source_type: 'WEB', read_at: new Date() });
    const { rows, total } = await resultsTable(id, null, null, viewer());
    expect(total).toBe(3);
    expect(rows.map((row) => row.entity.name)).toEqual(['Ravi', 'Meera', 'Runners']);
    expect(rows[1]).toMatchObject({ distance_km: 1, distance_approximate: false, driving: { minutes: 9 }, walking: null, compatibility: { score: 60 }, evidence_count: 1, past_events: 0, has_contact: false });
    expect(rows[2]).toMatchObject({ distance_km: null, distance_approximate: true, compatibility: null, evidence_count: 0 });
  });

  it('filters, searches, sorts and pages them', async () => {
    const { id } = await around();
    const ask = async (query: Parameters<typeof resultsTable>[2]) => (await resultsTable(id, null, query, viewer())).rows.map((row) => row.entity.name);
    const only = (filter: TableFilterInput) => ask({ filters: [filter] });
    await expect(only({ field: 'entity_type', op: 'eq', value: 'COMMUNITY' })).resolves.toEqual(['Runners']);
    await expect(only({ field: 'distance_km', op: 'lte', value: '2' })).resolves.toEqual(['Meera']);
    await expect(only({ field: 'compatibility_score', op: 'gte', value: '70' })).resolves.toEqual(['Ravi']);
    await expect(only({ field: 'quality_score', op: 'between', values: ['60', '80'] })).resolves.toEqual(['Meera']);
    await expect(only({ field: 'driving_minutes', op: 'lte', value: '10' })).resolves.toEqual(['Meera']);
    await expect(ask({ search: 'clay' })).resolves.toEqual(['Meera']);
    // An unknown distance or time is farther than any known one, never nearer.
    await expect(ask({ sort_by: 'distance_km', sort_dir: 'asc' })).resolves.toEqual(['Meera', 'Ravi', 'Runners']);
    await expect(ask({ sort_by: 'driving_minutes', sort_dir: 'asc', page_size: 1 })).resolves.toEqual(['Meera']);
    await expect(ask({ sort_by: 'name', sort_dir: 'asc', page: 2, page_size: 2 })).resolves.toEqual(['Runners']);
  });

  it('keeps to one research when asked, and to one city for a city admin', async () => {
    const { id } = await around();
    expect((await resultsTable(id, JOB, null, viewer())).total).toBe(2);
    expect((await resultsTable(id, 'job-2', null, viewer())).total).toBe(0);
    const pune = await resultsTable(id, null, null, cityViewer('Pune'));
    expect(pune.rows.map((row) => row.entity.name)).toEqual(['Ravi']);
    expect(pune.total).toBe(1);
  });

  it('finds the same connection from the other end, with the score that end gives', async () => {
    const { anchor, meera } = await around();
    await connection(anchor, meera, 1, null, scored(meera, anchor, 35));
    const { rows } = await resultsTable(String(meera._id), null, null, viewer());
    expect(rows).toMatchObject([{ entity: { name: 'The Barn' }, distance_km: 1, compatibility: { score: 35 } }]);
  });

  it('leaves out a row whose record or connection went away meanwhile', async () => {
    const { id, meera } = await around();
    const stranger = await entity('HOST', 'Stranger');
    const rows = await resultRows(id, [newId(), String(stranger._id), String(meera._id)], null);
    expect(rows.map((row) => row.entity.name)).toEqual(['Meera']);
  });
});

describe('the CRM standing of a result', () => {
  it('filters by the same standing the record itself shows, for every combination', async () => {
    const anchor = await placed('VENUE', 'The Barn', 0);
    const made: StrategicEntityDoc[] = [];
    for (const onboarding_status of ONBOARDING_STATUSES)
      for (const lead_id of [null, 'lead'])
        for (const added_job_id of [null, JOB, 'job-2']) made.push(await entity('HOST', [onboarding_status, lead_id, added_job_id].join(' '), { onboarding_status, lead_id: lead_id && newId(), added_job_id }));
    for (const target of made) await connection(anchor, target, 1, JOB);

    for (const job of [null, JOB]) {
      for (const status of CRM_STATUSES) {
        const wanted = made.filter((target) => crmStatusOf(target, job) === status).map((target) => target.name);
        const { rows } = await resultsTable(String(anchor._id), job, { filters: [{ field: 'crm_status', op: 'eq', value: status }], page_size: 100 }, viewer());
        expect(new Set(names(rows.map((row) => row.entity)))).toEqual(new Set(wanted));
        expect(rows.every((row) => row.entity.crm_status === status)).toBe(true);
      }
    }
    // The combinations did reach every standing.
    expect(new Set(made.map((target) => crmStatusOf(target, JOB)))).toEqual(new Set(CRM_STATUSES));
  });
});

describe('the map', () => {
  it('leaves out records nobody could place, and counts them', async () => {
    const anchor = await placed('VENUE', 'The Barn', 0);
    const [meera, unscored, lost] = [await placed('HOST', 'Meera', 1), await placed('HOST', 'Ravi', 2), await entity('HOST', 'Lost')];
    await connection(anchor, meera, 1, null, scored(anchor, meera, 60));
    await connection(anchor, unscored, null);
    await connection(anchor, lost, null);
    const map = await mapNetwork(anchor, null, null, viewer());
    expect(map).toMatchObject({ anchor: { name: 'The Barn' }, total: 3, unplaced: 1, truncated: false });
    expect(map.nodes.map((node) => [node.entity.name, node.distance_km, node.compatibility_score])).toEqual([['Meera', 1, 60], ['Ravi', null, null]]);
    // The map answers the same filters as the table.
    const filtered = await mapNetwork(anchor, null, { filters: [{ field: 'distance_km', op: 'lte', value: '5' }] }, viewer());
    expect(filtered).toMatchObject({ total: 1, unplaced: 0 });
  });

  it('draws at most 500 and says there are more', async () => {
    const anchor = await placed('VENUE', 'The Barn', 0);
    const { geo, place } = anchor;
    const targets = Array.from({ length: 501 }, (_, index) => ({ _id: new Types.ObjectId(), entity_type: 'HOST', name: `Host ${index}`, geo, place, candidate_id: newId() }));
    await StrategicEntityModel.insertMany(targets);
    await StrategicRelationModel.insertMany(targets.map((target) => ({ ...pairOf(String(anchor._id), String(target._id)), distance_km: 1 })));
    const map = await mapNetwork(anchor, null, null, viewer());
    expect(map.nodes).toHaveLength(500);
    expect(new Set(map.nodes.map((node) => node.entity.id)).size).toBe(500);
    expect(map).toMatchObject({ total: 501, unplaced: 0, truncated: true });
    await expect(allResults(String(anchor._id), null, null, viewer(), 1000)).resolves.toMatchObject({ total: 501, rows: { length: 501 } });
  });
});
