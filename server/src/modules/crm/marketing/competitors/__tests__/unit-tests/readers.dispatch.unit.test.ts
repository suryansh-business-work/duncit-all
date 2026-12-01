jest.mock('../../readers/instagram.reader', () => ({ readInstagram: jest.fn() }));
jest.mock('../../readers/youtube.reader', () => ({ readYoutube: jest.fn() }));
jest.mock('../../readers/website.reader', () => ({ readWebsite: jest.fn(), readReference: jest.fn() }));
jest.mock('../../readers/own.reader', () => ({ readConnectedAccount: jest.fn(), readWhatsappGroup: jest.fn() }));
jest.mock('../../readers/listing.reader', () => ({ readAppStore: jest.fn(), readByWebSearch: jest.fn(), readGooglePlace: jest.fn(), readPlayStore: jest.fn(), readTelegram: jest.fn() }));

import { logs } from '@observability/log';
import { SocialApiError } from '../../../social/providers/http';
import { noRead, readOf, SOURCE_KINDS, type ReadableSource, type ReadOptions, type ReadWay, type SourceKind } from '../../competitor.types';
import { readSource } from '../../readers';
import { readInstagram } from '../../readers/instagram.reader';
import { readAppStore, readByWebSearch, readGooglePlace, readPlayStore, readTelegram } from '../../readers/listing.reader';
import { readConnectedAccount, readWhatsappGroup } from '../../readers/own.reader';
import { readReference, readWebsite } from '../../readers/website.reader';
import { readYoutube } from '../../readers/youtube.reader';

/** Which reader reads what, and a reader that fails never taking the others down. */

const OPTIONS: ReadOptions = { posts: 25, pages: 3, messages: 100, now: new Date('2026-12-01T06:00:00Z') };
const source = (kind: SourceKind, social_account_id = ''): ReadableSource => ({ id: 's1', kind, url: 'https://misfits.in/', handle: 'misfits', social_account_id, subject: 'Misfits', city: '' });
const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);

const READERS: [SourceKind, typeof readInstagram, ReadWay][] = [
  ['INSTAGRAM', readInstagram, 'OFFICIAL_API'],
  ['YOUTUBE', readYoutube, 'OFFICIAL_API'],
  ['WEBSITE', readWebsite, 'PUBLIC_PAGE'],
  ['REFERENCE', readReference, 'PUBLIC_PAGE'],
  ['FACEBOOK', readByWebSearch, 'WEB_SEARCH'],
  ['THREADS', readByWebSearch, 'WEB_SEARCH'],
  ['X', readByWebSearch, 'WEB_SEARCH'],
  ['LINKEDIN', readByWebSearch, 'WEB_SEARCH'],
  ['PINTEREST', readByWebSearch, 'WEB_SEARCH'],
  ['TELEGRAM', readTelegram, 'PUBLIC_PAGE'],
  ['WHATSAPP_GROUP', readWhatsappGroup, 'WHATSAPP'],
  ['GOOGLE_PLACE', readGooglePlace, 'WEB_SEARCH'],
  ['PLAY_STORE', readPlayStore, 'PUBLIC_PAGE'],
  ['APP_STORE', readAppStore, 'OFFICIAL_API'],
];

it('has a reader for every kind of source', () => {
  expect(new Set(READERS.map(([kind]) => kind))).toEqual(new Set(SOURCE_KINDS));
});

it.each(READERS)('%s is read by its own reader, and a failure keeps the way it was read', async (kind, reader, by) => {
  const mock = reader as unknown as jest.Mock;
  const answer = readOf(by, { profile: { name: kind } });
  mock.mockResolvedValueOnce(answer);
  expect(await readSource(source(kind), OPTIONS)).toBe(answer);
  expect(mock).toHaveBeenCalledWith(source(kind), OPTIONS);
  mock.mockRejectedValueOnce(new Error('it broke'));
  expect(await readSource(source(kind), OPTIONS)).toMatchObject({ status: 'FAILED', read_by: by, message: 'it broke', items: [] });
});

describe('one of our own connected accounts', () => {
  const connected = readConnectedAccount as unknown as jest.Mock;
  const instagram = readInstagram as unknown as jest.Mock;
  const youtube = readYoutube as unknown as jest.Mock;

  beforeEach(() => {
    for (const mock of [connected, instagram, youtube, readByWebSearch as unknown as jest.Mock]) mock.mockReset();
    connected.mockResolvedValue(readOf('CONNECTED_ACCOUNT', {}));
  });

  it.each([
    ['INSTAGRAM', instagram],
    ['YOUTUBE', youtube],
  ] as const)('is read on %s as a competitor would be, so both sides are measured alike', async (kind, reader) => {
    const answer = readOf('OFFICIAL_API', { profile: { name: 'Duncit' } });
    reader.mockResolvedValueOnce(answer);
    expect(await readSource(source(kind, 'acc1'), OPTIONS)).toBe(answer);
    expect(connected).not.toHaveBeenCalled();
  });

  it.each([
    ['could not be reached', () => Promise.reject(new Error('down'))],
    ['was refused', () => Promise.resolve(noRead('UNREADABLE', 'OFFICIAL_API', 'personal account'))],
    ['was read some other way', () => Promise.resolve(readOf('WEB_SEARCH', {}))],
  ])('falls back to what its own sync kept when the network %s', async (_why, answer) => {
    instagram.mockImplementationOnce(answer);
    expect((await readSource(source('INSTAGRAM', 'acc1'), OPTIONS)).read_by).toBe('CONNECTED_ACCOUNT');
    expect(instagram).toHaveBeenCalledTimes(1);
  });

  it.each(['FACEBOOK', 'THREADS', 'X', 'LINKEDIN', 'PINTEREST'] as const)('comes from its own sync on %s, which shows strangers little', async (kind) => {
    expect((await readSource(source(kind, 'acc1'), OPTIONS)).read_by).toBe('CONNECTED_ACCOUNT');
    expect(readByWebSearch).not.toHaveBeenCalled();
  });

  it('is not looked up on its network when it has no name there', async () => {
    await readSource({ ...source('INSTAGRAM', 'acc1'), handle: 'acc1' }, OPTIONS);
    expect(instagram).not.toHaveBeenCalled();
  });

  it('is a failed read with its reason when its sync has nothing either', async () => {
    connected.mockRejectedValueOnce(new Error('gone'));
    expect(await readSource(source('LINKEDIN', 'acc1'), OPTIONS)).toMatchObject({ status: 'FAILED', read_by: 'CONNECTED_ACCOUNT', message: 'gone' });
  });
});

it('says the network’s own words, cut to fit, and logs which source it was', async () => {
  const mock = readYoutube as unknown as jest.Mock;
  mock.mockRejectedValueOnce(new SocialApiError('YouTube', 403, 'q'.repeat(400), false));
  const refused = await readSource(source('YOUTUBE'), OPTIONS);
  expect(refused.message).toHaveLength(300);
  expect(refused.message.startsWith('YouTube: qqq')).toBe(true);
  expect(warn).toHaveBeenLastCalledWith('competitors', 'read', expect.objectContaining({ source_id: 's1', kind: 'YOUTUBE' }));
  mock.mockRejectedValueOnce('a plain word');
  expect((await readSource(source('YOUTUBE'), OPTIONS)).message).toBe('a plain word');
});
