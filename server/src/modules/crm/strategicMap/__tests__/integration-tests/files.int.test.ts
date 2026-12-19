import { ANDHERI, buildIndexes, contact, find, lead, leadCounts, leadEntity, north, outside, partnerHost, partnerVenue, place, quietCity, viewer } from '../fixtures';
import * as XLSX from 'xlsx';
import { capturePdfText } from '@test/pdf-text';
import { HostLeadModel } from '@modules/crm/crm/crm.model';
import { cityViewer, routesAnswer } from '@modules/crm/strategic/__tests__/fixtures.upper';
import { syncPartners } from '@modules/crm/strategic/strategic.entities';
import { StrategicEntityModel } from '@modules/crm/strategic/strategic.model';
import { renderPdf } from '@services/pdf/document';
import { MAP_LIMITS } from '../../strategicMap.constants';
import { NEARBY_NOTES } from '../../strategicMap.export';
import { StrategicMapModel } from '../../strategicMap.model';
import { printable } from '../../strategicMap.report';
import { strategicMapService as service } from '../../strategicMap.service';

/** A list as a file, and a file read back against what Duncit already has. */

beforeAll(buildIndexes);
beforeEach(quietCity);
afterEach(() => jest.restoreAllMocks());

const anchorLead = async () => String((await leadEntity('HOST', await lead('HOST', 'Centre', ANDHERI)))._id);
function sheetsOf(base64: string): Record<string, unknown[][]> {
  const book = XLSX.read(base64, { type: 'base64' });
  return Object.fromEntries(book.SheetNames.map((name) => [name, XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[name], { header: 1 })]));
}
const named = ([header, ...rows]: unknown[][]) => rows.map((row) => Object.fromEntries(header.map((name, index) => [String(name), row[index]])));
/** A PDF whose pages hold these lines. */
const pdfOf = async (...pages: string[][]) =>
  (
    await renderPdf((doc) => {
      pages.forEach((lines, index) => {
        if (index > 0) doc.addPage();
        for (const line of lines) doc.fontSize(10).text(line);
      });
    })
  ).toString('base64');

async function world() {
  const id = await anchorLead();
  const meera = await lead('HOST', 'Meera', north(1), { lead_status: 'Contacted', assigned_to: 'Ravi', quality: { score: 72 }, ...contact('9811122233', 'meera@clay.in') });
  const venue = await partnerVenue('Doolally Taproom', north(2), { owner_phone: '9811100010', owner_email: 'doolally@example.test' });
  await lead('VENUE', 'Bandra Hall', north(9), contact('9811100099'));
  await find(id);
  return { id, meera, venue, meera_record: String((await leadEntity('HOST', meera))._id) };
}

describe('the spreadsheet', () => {
  it('holds every match with its contacts, distances and CRM status, and says what is true of it', async () => {
    const { id, meera, meera_record } = await world();
    routesAnswer(1500, '300s');
    await service.measure(viewer(), id, [meera_record]);
    const file = await service.export(viewer(), id, 'XLSX', null);
    expect(file).toMatchObject({ filename: 'strategic-nearby-centre.xlsx', count: 2, total: 2, mime_type: expect.stringContaining('spreadsheetml') });
    const { Summary, Nearby } = sheetsOf(file.base64);
    expect(Summary).toEqual(expect.arrayContaining([['Record', 'Centre'], ['Radius (km)', 5], ['Records in this file', 2]]));
    for (const line of NEARBY_NOTES) expect(Summary).toContainEqual([line]);
    const rows = named(Nearby);
    expect(rows.find((row) => row.Name === 'Meera')).toMatchObject({
      'Straight-line distance (km)': 1,
      'Distance is approximate': 'No',
      'Driving distance (km)': 1.5,
      'Driving time (min)': 5,
      'Walking distance (km)': 1.5,
      'Quality score': 72,
      'CRM status': 'Contacted',
      'In progress': 'Yes',
      'Assigned to': 'Ravi',
      Phone: '9811122233',
      Email: 'meera@clay.in',
      Reference: meera_record,
      'CRM record': expect.stringContaining(meera),
    });
    expect(rows.find((row) => row.Name === 'Doolally Taproom')).toMatchObject({ 'Onboarding status': 'ONBOARDED', 'In progress': 'No', Phone: '9811100010' });
  });

  it('holds only the rows the table shows for the same filters', async () => {
    const { id } = await world();
    const query = { filters: [{ field: 'entity_type', op: 'eq', value: 'VENUE' }] } as never;
    await expect(service.export(viewer(), id, 'XLSX', query)).resolves.toMatchObject({ count: 1, total: 1 });
  });

  it('never carries the home a list was measured from', async () => {
    const host = await partnerHost('Drishti Agarwal', { full_address: '9 Home Lane, Versova, Mumbai' });
    await syncPartners('HOST');
    const id = String((await StrategicEntityModel.findOne({ partner_id: host.id }))?._id);
    outside.geocode.mockResolvedValue(place(ANDHERI));
    await find(id);
    const { Summary } = sheetsOf((await service.export(viewer(), id, 'XLSX', null)).base64);
    expect(Summary).toContainEqual(['Measured from', 'Registered address (kept private)']);
    expect(JSON.stringify(Summary)).not.toContain('Home Lane');
  });

  it('needs a list first', async () => {
    const id = await anchorLead();
    await expect(service.export(viewer(), id, 'PDF', null)).rejects.toThrow('Find nearby matches first');
    await StrategicMapModel.create({ anchor_id: id, centre: { key: 'a', group: 'CRM', source: 'CRM_PIN', ...ANDHERI, precision: 'EXACT' } });
    await expect(service.export(viewer(), id, 'PDF', null)).rejects.toThrow('Find nearby matches first');
  });
});

describe('the printed list', () => {
  it('draws the circle, every row and a reference to read it back by', async () => {
    const { id, meera_record } = await world();
    let file = { mime_type: '', base64: '' };
    const drawn = await capturePdfText(async () => {
      file = await service.export(viewer(), id, 'PDF', null);
    });
    const text = drawn.map((entry) => entry.text).join('\n');
    expect(file.mime_type).toBe('application/pdf');
    expect(Buffer.from(file.base64, 'base64').subarray(0, 5).toString()).toBe('%PDF-');
    for (const words of ['STRATEGIC NEARBY MAP', 'Radius: 5.0 km', 'Meera', `Ref: ${meera_record}`, '9811122233', 'In progress: Ravi', 'Quality: 72', 'Circle: 5.0 km from the centre']) expect(text).toContain(words);
  });

  it('says in words what a row does not have', () => {
    const row = { entity_type: 'VENUE', record_id: 'r1', name: 'Attic', category: '', address: '', area: 'Juhu', city: 'Mumbai', distance_km: 1.2, distance_approximate: true, driving: { distance_km: 2, minutes: 8 }, walking: { distance_km: 1.8, minutes: 22 }, quality_score: null, compatibility_score: 40, crm_status: '', in_progress: false, assigned_to: '', onboarding_status: 'ONBOARDED', contacts: [], crm_url: null, partner_url: null };
    const [, , distance, scores, status, reach, link] = printable(row as never);
    expect(distance).toContain('1.2 km straight line, approximate');
    expect(distance).toContain('2.0 km drive, 8 min');
    expect(distance).toContain('1.8 km walk, 22 min');
    expect(scores).toContain('Quality: not scored');
    expect(status).toContain('Not a CRM lead');
    expect([reach, link]).toEqual(['No contact', '-']);
    const [, , , , working, mail, partner] = printable({ ...row, crm_status: 'New', in_progress: true, partner_url: 'https://p', contacts: [{ name: 'Desk', phone: '', email: '' }, { name: 'Meera', phone: '', email: 'meera@clay.in' }] } as never);
    expect(working).toContain('In progress');
    expect(mail).toContain('meera@clay.in');
    expect(partner).toBe('https://p');
  });
});

describe('reading a PDF back', () => {
  it('knows every record of an exported list by its reference', async () => {
    const { id } = await world();
    const file = await service.export(viewer(), id, 'PDF', null);
    const answer = await service.readPdf(viewer(), id, `data:application/pdf;base64,${file.base64}`);
    expect(answer.rows.map((row) => [row.record.name, row.matched_by, row.in_list, row.inside_radius])).toEqual([
      ['Meera', 'REFERENCE', true, true],
      ['Doolally Taproom', 'REFERENCE', true, true],
    ]);
    expect(answer.unmatched_total).toBe(0);
  });

  it('finds people by phone, email, Instagram and lead id, and lists what it does not know without adding it', async () => {
    const { id, meera } = await world();
    await lead('CREATOR', 'Kabir', north(3), { instagram_link: 'https://www.instagram.com/kabir.clicks/' });
    await lead('ECOMM', 'Clay Shop', north(3), contact('9811100066'));
    const before = await leadCounts();
    const base64 = await pdfOf(
      ['Lead list', `Lead ${meera}`, '98111 00099', 'doolally@example.test', 'instagram.com/kabir.clicks', '9811100066'],
      ['9800000001', 'stranger@example.test', '@nobody.here', 'aaaaaaaaaaaaaaaaaaaaaaaa']
    );
    const answer = await service.readPdf(viewer(), id, base64);
    expect(answer.rows.map((row) => [row.record.name, row.matched_by, row.in_list, row.inside_radius])).toEqual([
      ['Meera', 'REFERENCE', true, true],
      ['Doolally Taproom', 'EMAIL', true, true],
      ['Kabir', 'INSTAGRAM', false, true],
      ['Bandra Hall', 'PHONE', false, false],
    ]);
    expect(answer.unmatched).toEqual(expect.arrayContaining(['stranger@example.test', '@nobody.here', 'aaaaaaaaaaaaaaaaaaaaaaaa']));
    expect(answer.unmatched_total).toBe(answer.unmatched.length);
    await expect(leadCounts()).resolves.toEqual(before);
  });

  it('knows a listed record by its exact name, unless two are called that', async () => {
    const id = await anchorLead();
    await lead('VENUE', 'Brew Yard', north(1));
    await lead('HOST', 'Meera', north(1));
    await lead('HOST', 'Meera', north(3));
    await find(id);
    const answer = await service.readPdf(viewer(), id, await pdfOf(['brew yard', 'Meera']));
    expect(answer.rows).toMatchObject([{ record: { name: 'Brew Yard' }, matched_by: 'NAME' }]);
    // A row whose record is gone names nobody.
    await StrategicEntityModel.deleteMany({ name: 'Brew Yard' });
    await expect(service.readPdf(viewer(), id, await pdfOf(['Brew Yard']))).resolves.toMatchObject({ rows: [] });
  });

  it('answers a listed business by its one row, leaves out the centre, and measures nothing without a list', async () => {
    const centre = await lead('HOST', 'Centre', ANDHERI, contact('9811177777'));
    const id = String((await leadEntity('HOST', centre))._id);
    await leadEntity('VENUE', await lead('VENUE', 'Brew Yard', north(1), contact('9811100031')));
    const twin = await lead('VENUE', 'Brew Yard Bar', north(1), contact('9811100031'));
    const nowhere = await lead('VENUE', 'Nowhere', null);
    const file = await pdfOf([`${centre} ${twin} ${nowhere}`]);
    const before = await service.readPdf(viewer(), id, file);
    expect(before.rows).toMatchObject([{ distance_km: null, inside_radius: false }, { distance_km: null }]);
    await find(id);
    const after = await service.readPdf(viewer(), id, file);
    expect(after.rows.map((row) => [row.record.name, row.distance_km, row.in_list])).toEqual([
      ['Brew Yard', 1, true],
      ['Nowhere', null, false],
    ]);
  });

  it('shows nobody of another city to somebody of one city', async () => {
    const { id, meera } = await world();
    const file = await pdfOf([meera]);
    await expect(service.readPdf(viewer({ city: 'Mumbai' }), id, file)).resolves.toMatchObject({ rows: [{ record: { name: 'Meera' } }] });
    await HostLeadModel.updateOne({ _id: meera }, { $set: { city: 'Pune' } });
    await expect(service.readPdf(viewer({ city: 'Mumbai' }), id, file)).resolves.toMatchObject({ rows: [] });
    await expect(service.readPdf(cityViewer('Pune'), id, file)).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
  });

  it('refuses a file that is not a PDF, is broken, has no text, or is too long or too big', async () => {
    const id = await anchorLead();
    const read = (base64: string) => service.readPdf(viewer(), id, base64);
    await expect(read(Buffer.from('hello').toString('base64'))).rejects.toThrow('not a PDF');
    await expect(read(Buffer.from('%PDF-1.4 broken').toString('base64'))).rejects.toThrow('could not be read');
    await expect(read(await pdfOf([]))).rejects.toThrow('no text in it');
    await expect(read(await pdfOf(...Array.from({ length: MAP_LIMITS.pdfPages + 1 }, () => ['page'])))).rejects.toThrow('more than 60 pages');
    await expect(read(Buffer.alloc(MAP_LIMITS.pdfBytes + 1).toString('base64'))).rejects.toThrow('larger than 5 MB');
  });

  it('finds nothing in a page of plain words', async () => {
    const id = await anchorLead();
    await expect(service.readPdf(viewer(), id, await pdfOf(['Just notes']))).resolves.toEqual({ rows: [], unmatched: [], unmatched_total: 0 });
  });
});
