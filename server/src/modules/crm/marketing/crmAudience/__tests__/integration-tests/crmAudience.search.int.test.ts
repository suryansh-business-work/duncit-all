jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(async () => '') }));

import { AudienceListModel } from '../../../audienceList.model';
import { audienceListService } from '../../../audienceList.service';
import { crmAudienceService } from '../../crmAudience.service';
import type { CrmAudienceRule } from '../../crmAudience.types';
import { EVERY_TYPE, community, contact, creator, define, holds, host, isIn, rewrite, seller, venue, waLead } from '../fixtures';

/**
 * The free text saved with a list: part of who it holds, looked for in names
 * and places — and never in an address or a number, which a marketer who sees
 * them masked could otherwise guess one search at a time.
 */

const found = (search: string, ...rules: CrmAudienceRule[]) => holds({ ...define(EVERY_TYPE, rules), search });

describe('what it finds', () => {
  beforeEach(async () => {
    await venue('Clay Studio', { city: 'Pune', area: 'Baner', contacts: [contact({ name: 'Asha Rao', email: 'owner@clay.in', mobile_number: '9876500001', whatsapp_number: '9876500011' })], website: 'https://clay.in' });
    await host('Ravi Kumar', { city: 'Goa', instagram_link: 'https://instagram.com/ravi.clay' });
    await seller('Mitti Store', { city: 'Delhi', contacts: [contact({ name: 'Bina' }), contact({ name: 'Asha Menon' })] });
    await creator('Dev', { city: '', handle: '@claydaily' });
    await community('Potters', { city: 'Pune', area: 'Kothrud' });
    await waLead('919876500099', { name: 'Chitra', push_name: 'Chitra Clay', city: 'Nashik', area: 'College Road' });
  });

  it.each([
    ['clay', ['Chitra', 'Clay Studio', 'Dev']],
    ['CLAY STUDIO', ['Clay Studio']],
    ['asha', ['Clay Studio', 'Mitti Store']],
    ['pune', ['Clay Studio', 'Potters']],
    ['kothrud', ['Potters']],
    ['college road', ['Chitra']],
    ['nashik', ['Chitra']],
    ['claydaily', ['Dev']],
    ['clay.in', ['Clay Studio']],
    ['ravi', ['Ravi Kumar']],
    ['mitti', ['Mitti Store']],
    // Only as it is written: not a pattern, and not in what a lead's links say.
    ['clay.studio', []],
    ['.*', []],
    ['instagram', []],
  ])('%p: %p', async (text, names) => {
    expect(await found(text)).toEqual(names);
  });

  it.each(['owner@clay.in', 'owner@', '9876500001', '9876500011', '919876500099', '98765'])('never %p, whoever is asking', async (text) => {
    expect(await found(text)).toEqual([]);
    for (const full of [true, false]) {
      expect((await crmAudienceService.previewTable({ ...define(EVERY_TYPE), search: text }, full)).total).toBe(0);
    }
  });

  it('nor a number or an address somebody typed where a contact’s name goes', async () => {
    await venue('Cafe', { contacts: [contact({ name: '98765 00007' }), contact({ name: 'boss@mud.in' }), contact({ name: 'Disha' })] });
    for (const text of ['98765', 'boss', 'mud.in']) expect([text, await found(text)]).toEqual([text, []]);
    expect(await found('disha')).toEqual(['Cafe']);
  });

  it('nor a number or an address put where a website or a handle goes', async () => {
    await venue('Chat Link', { website: 'https://wa.me/919876500055' });
    await venue('Mail Link', { website: 'mailto:owner@mud.in' });
    await seller('Address', { website: 'owner@mud.in' });
    await creator('Number', { handle: '+91 98765 00077' });
    await creator('Mail', { handle: 'owner@mud.in' });
    await community('Call', { website: 'tel:+919876500088' });
    for (const text of ['98765', '919876500055', 'owner@mud', 'mud.in']) expect([text, await found(text)]).toEqual([text, []]);
    // A channel named with an @ is a channel, and a site is not a number for how its name ends.
    await venue('Tube', { website: 'https://www.youtube.com/@mudtube' });
    await venue('Media', { website: 'https://kerawa.media/grandhotel:mudtube' });
    expect(await found('mudtube')).toEqual(['Media', 'Tube']);
  });

  it('is needed beside the filters, whichever of them is enough', async () => {
    expect(await found('clay', isIn('city', 'Pune', 'Nashik'))).toEqual(['Chitra', 'Clay Studio']);
    const any = { ...define(EVERY_TYPE), search: 'clay', match: 'ANY', groups: [{ rules: [isIn('city', 'Pune')] }, { rules: [isIn('city', 'Goa')] }] };
    expect(await holds(any)).toEqual(['Clay Studio']);
  });

  it('is counted like any filter', async () => {
    const counts = await crmAudienceService.preview({ ...define(EVERY_TYPE), search: 'clay' });
    expect(counts).toMatchObject({ total: 3, with_email: 1, with_whatsapp: 2 });
    expect(counts.by_type.filter((row) => row.count > 0).map((row) => row.lead_type)).toEqual(['VENUE_LEAD', 'CREATOR_LEAD', 'WA_USER_LEAD']);
  });

  it('the table is searched within it', async () => {
    const page = await crmAudienceService.previewTable({ ...define(EVERY_TYPE), search: 'clay' }, true, { search: 'pune' });
    expect(page.rows.map((row) => row.name)).toEqual(['Clay Studio']);
  });
});

describe('a list saved with one', () => {
  const save = (over: { mode?: string; search?: string } = {}) =>
    audienceListService.createCrm({ name: 'Clay', owner: 'Asha', mode: over.mode, definition: { ...define(['VENUE_LEAD']), search: over.search ?? ' clay ' } });
  const names = async (id: string) => {
    const page = await audienceListService.crmMembersTable(id, true, { page_size: 100, sort_by: 'name', sort_dir: 'asc' });
    expect((await audienceListService.get(id))?.member_count).toBe(page.total);
    return page.rows.map((row) => row.name);
  };

  it('says what it is, trimmed, wherever the list is read', async () => {
    await venue('Clay Studio');
    const list = await save();
    expect(list).toMatchObject({ search: 'clay', member_count: 1 });
    expect((await audienceListService.get(list.id))?.search).toBe('clay');
    expect((await audienceListService.table(null, 'CRM')).rows.map((row) => row.search)).toEqual(['clay']);
    expect((await AudienceListModel.findById(list.id))?.search).toBe('clay');
    expect((await save({ search: '  ' })).search).toBe('');
  });

  it('too long to keep is refused, and nothing is saved', async () => {
    await expect(save({ search: 'x'.repeat(201) })).rejects.toMatchObject({ message: 'Keep the search under 200 characters', extensions: { code: 'BAD_USER_INPUT', field: 'search' } });
    expect(await AudienceListModel.countDocuments()).toBe(0);
  });

  it('follows it while it is LIVE, keeps who it held while it is FIXED, and grows by it while it is GROWING', async () => {
    const renamed = await venue('Clay One');
    const live = await save();
    const fixed = await save({ mode: 'FIXED' });
    const growing = await save({ mode: 'GROWING' });
    await rewrite('VENUE_LEAD', renamed._id, { venue_name: 'Mud One' });
    await venue('Clay Two');
    await venue('Wood Two');
    await audienceListService.growAll();

    expect(await names(live.id)).toEqual(['Clay Two']);
    expect(await names(fixed.id)).toEqual(['Mud One']);
    expect(await names(growing.id)).toEqual(['Clay Two', 'Mud One']);
  });

  it('is copied with it, as the record of how it was built', async () => {
    await venue('Clay One');
    const copy = await audienceListService.duplicateAsFixed((await save()).id, 'Frozen');
    expect(copy).toMatchObject({ mode: 'FIXED', search: 'clay', member_count: 1 });
    await venue('Clay Two');
    expect(await names(copy.id)).toEqual(['Clay One']);
  });
});
