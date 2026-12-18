import { cityViewer, connection, configOf, entity, geoOf, hostLead, jobAt, person, placeOf, placed, at, quietWorld, scored, USER_ID, viewer } from '../fixtures.upper';
import { capturePdfText } from '@test/pdf-text';
import * as XLSX from 'xlsx';
import * as entities from '../../strategic.entities';
import { exportNetwork, LIMITATIONS } from '../../strategic.export';
import { StrategicAuditModel, StrategicEvidenceModel } from '../../strategic.model';

beforeEach(async () => {
  quietWorld();
  await person('Asha', ['ONBOARDING_MANAGER'], { id: USER_ID });
});
afterEach(() => jest.restoreAllMocks());

const request = (anchorId: string, over: object = {}) => ({ anchorId, jobId: null, query: null, format: 'XLSX' as const, ...over });

/** The sheets of an exported file, as rows of cells. */
function sheetsOf(base64: string): Record<string, unknown[][]> {
  const book = XLSX.read(base64, { type: 'base64' });
  return Object.fromEntries(book.SheetNames.map((name) => [name, XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[name], { header: 1 })]));
}
/** One result as column name → value. */
const named = ([header, ...rows]: unknown[][]) => rows.map((row) => Object.fromEntries(header.map((name, index) => [String(name), row[index]])));

describe('the spreadsheet', () => {
  it('holds every match with its contacts, routes and sources, and says what it cannot know', async () => {
    const anchor = await placed('VENUE', 'The Barn', 0);
    const lead_id = await hostLead('Meera', { instagram_link: 'https://www.instagram.com/claystudio/', contacts: [{ name: 'Meera', role: 'Owner', mobile_number: '9811122233', email: 'meera@clay.in' }, { name: '', mobile_number: '9811122244' }] });
    const event = { title: 'Clay night', date: new Date('2026-11-20T12:00:00.000Z'), place: 'Attic', price: 900, state: 'COMPLETED', source_url: 'https://events.in/clay', quote: 'Clay night sold out' };
    const meera = await placed('HOST', 'Meera', 1, { lead_id, quality_score: 70, facts: { events: [event], booking_links: ['https://book.in/meera'] } });
    const route = { distance_km: 1.4, minutes: 6, at: new Date() };
    const job = await jobAt(anchor, 'DONE', { status: 'COMPLETED', config: configOf({ radius_km: 12 }) });
    await connection(anchor, meera, 1, String(job._id), { ...scored(anchor, meera, 60), walking: route, driving: route });
    await connection(anchor, await entity('HOST', 'Ravi'), null);
    const proof = { entity_id: String(meera._id), source_type: 'WEB', read_at: new Date(), quote: 'q', source_url: 'https://events.in/clay' };
    await StrategicEvidenceModel.insertMany([{ ...proof, field: 'event', value: 'Clay night' }, { ...proof, field: 'avg_ticket_price', value: '900' }]);

    const file = await exportNetwork(viewer(), request(String(anchor._id), { jobId: String(job._id) }));

    expect(file).toMatchObject({ filename: 'strategic-network-the-barn.xlsx', count: 1, total: 1, mime_type: expect.stringContaining('spreadsheetml') });
    const { Summary, Network, Events } = sheetsOf(file.base64);
    expect(Summary).toEqual(expect.arrayContaining([['Anchor', 'The Barn'], ['Location source', 'BUSINESS_COORDINATES'], ['Radius (km)', 12], ['Connections that match', 1]]));
    for (const line of LIMITATIONS) expect(Summary).toContainEqual([line]);
    expect(named(Network)).toEqual([
      expect.objectContaining({
        Name: 'Meera',
        'Straight-line distance (km)': 1,
        'Distance is approximate': 'No',
        'Walking time (min)': 6,
        'Driving distance (km)': 1.4,
        'Compatibility score': 60,
        'CRM status': 'EXISTING',
        Contact: 'Meera, Owner',
        Phone: '9811122233; 9811122244',
        Email: 'meera@clay.in',
        Instagram: 'https://www.instagram.com/claystudio/',
        'Booking links': 'https://book.in/meera',
        Sources: 'https://events.in/clay',
      }),
    ]);
    expect(named(Events)).toMatchObject([{ Name: 'Meera', Event: 'Clay night', Place: 'Attic', 'Price (INR)': 900, State: 'COMPLETED' }]);
  });

  it('writes a cell that starts like a formula as text', async () => {
    const evil = ['=HYPERLINK("http://x.in","Pay")', '+91 98', '-1+1', '@SUM(A1)'];
    const anchor = await entity('VENUE', '=cmd()');
    for (const name of evil) await connection(anchor, await entity('HOST', name, { place: placeOf({ address: name }), geo: geoOf(at(1)), facts: { events: [{ title: name, place: name, state: 'UNCONFIRMED' }] } }));

    const { base64, filename } = await exportNetwork(viewer(), request(String(anchor._id)));

    const { Summary, Network, Events } = sheetsOf(base64);
    expect(Summary[1]).toEqual(['Anchor', "'=cmd()"]);
    expect(filename).toBe('strategic-network-cmd.xlsx');
    const sorted = (values: unknown[]) => values.map(String).sort((a, b) => a.localeCompare(b));
    const written = sorted(evil.map((name) => `'${name}`));
    expect(sorted(named(Network).map((row) => row.Name))).toEqual(written);
    expect(sorted(named(Network).map((row) => row.Address))).toEqual(written);
    for (const column of ['Name', 'Event', 'Place']) expect(sorted(named(Events).map((row) => row[column]))).toEqual(written);
    // No cell of the file is a formula.
    const book = XLSX.read(base64, { type: 'base64' });
    const formulas = Object.values(book.Sheets).flatMap((sheet) => Object.values(sheet).filter((cell) => (cell as XLSX.CellObject)?.f !== undefined));
    expect(formulas).toEqual([]);
  });

  it('is a valid file when nothing matched, even for a name with no letters in it', async () => {
    const anchor = await entity('HOST', 'मीरा');
    const file = await exportNetwork(viewer(), request(String(anchor._id)));
    expect(file).toMatchObject({ filename: 'strategic-network-report.xlsx', count: 0, total: 0 });
    const { Summary, Network } = sheetsOf(file.base64);
    expect(Summary).toEqual(expect.arrayContaining([['Location source', 'Not found'], ['Radius (km)', 'All connections']]));
    expect(Network).toHaveLength(1);
  });

  it('leaves out a record deleted while the file is being made', async () => {
    const anchor = await entity('VENUE', 'The Barn');
    await connection(anchor, await entity('HOST', 'Meera'));
    const read = entities.entitiesByIds;
    // The rows are read, then the record goes, then its contacts are asked for.
    jest.spyOn(entities, 'entitiesByIds').mockImplementationOnce(read).mockImplementationOnce((() => Promise.resolve([])) as unknown as typeof read);
    await expect(exportNetwork(viewer(), request(String(anchor._id)))).resolves.toMatchObject({ count: 0, total: 1 });
  });
});

describe('the PDF', () => {
  it('is drawn from the same rows', async () => {
    const anchor = await placed('VENUE', 'The Barn', 0);
    await connection(anchor, await placed('HOST', 'Meera', 1));
    let file = { base64: '' };
    const drawn = await capturePdfText(async () => {
      file = await exportNetwork(viewer(), request(String(anchor._id), { format: 'PDF' }));
    });
    expect(file).toMatchObject({ filename: 'strategic-network-the-barn.pdf', mime_type: 'application/pdf', count: 1 });
    expect(Buffer.from(file.base64, 'base64').subarray(0, 5).toString()).toBe('%PDF-');
    expect(drawn.some(({ text }) => text.split('\n').includes('Meera'))).toBe(true);
  });
});

describe('every export', () => {
  it('is written to the audit log before the file is made, and not made when it cannot be', async () => {
    const anchor = await entity('VENUE', 'The Barn');
    await exportNetwork(viewer({ via: 'MCP' }), request(String(anchor._id)));
    expect(await StrategicAuditModel.find({ action: 'EXPORT' }).lean()).toMatchObject([{ entity_id: String(anchor._id), detail: 'XLSX, 0 of 0', via: 'MCP', actor: { id: USER_ID, name: 'Asha Rao' } }]);
    jest.spyOn(StrategicAuditModel, 'create').mockRejectedValueOnce(new Error('audit log is away'));
    const contacts = jest.spyOn(entities, 'entitiesByIds');
    await expect(exportNetwork(viewer(), request(String(anchor._id)))).rejects.toThrow('audit log is away');
    expect(contacts).not.toHaveBeenCalled();
  });

  it('is refused for an anchor outside the viewer\'s city', async () => {
    const anchor = await entity('VENUE', 'The Barn');
    await expect(exportNetwork(cityViewer('Pune'), request(String(anchor._id)))).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    await expect(StrategicAuditModel.countDocuments()).resolves.toBe(0);
  });
});
