/**
 * The pure halves of the social chats: what each network takes, the emails,
 * phones and links read out of words, whose profile an address is, and the
 * days a review or an export covers.
 */
import { setAppTimeSettings } from '@utils/app-time';
import { CHAT_CHANNELS, canDeleteMessage, checkAttachment } from '../../social.chat.channels';
import { checkContent, checkDmText, limitOf } from '../../social.chat.content';
import { contactsIn } from '../../social.chat.contacts';
import { urlsIn } from '../../social.chat.links';
import { profileOf } from '../../social.chat.match';
import { periodOf, personOf } from '../../social.chat.period';
import type { SocialConversationDoc } from '../../social.conversation.model';

const CDN = 'https://ik.imagekit.io/duncit/chats';
const refusal = (message: RegExp) => expect.objectContaining({ message: expect.stringMatching(message), extensions: { code: 'BAD_USER_INPUT' } });
const refused = (work: () => void) => {
  try {
    work();
  } catch (error) {
    return error;
  }
  return null;
};

describe('checkAttachment', () => {
  it.each([
    ['INSTAGRAM', 'IMAGE', 'a.JPG'],
    ['INSTAGRAM', 'FILE', 'menu.pdf'],
    ['FACEBOOK', 'FILE', 'prices.xlsx'],
    ['FACEBOOK', 'AUDIO', 'note.m4a'],
    ['X', 'VIDEO', 'clip.mp4'],
  ] as const)('%s takes a %s named %s', (platform, kind, name) => {
    expect(refused(() => checkAttachment(platform, { kind, url: `${CDN}/${name}?tr=orig` }))).toBeNull();
  });

  it('refuses a kind the network does not take, an address that is not ours, and the wrong type of file', () => {
    expect(refused(() => checkAttachment('X', { kind: 'AUDIO', url: `${CDN}/a.mp3` }))).toEqual(refusal(/X does not take this kind/));
    expect(refused(() => checkAttachment('THREADS', { kind: 'IMAGE', url: `${CDN}/a.png` }))).toEqual(refusal(/THREADS does not take/));
    expect(refused(() => checkAttachment('INSTAGRAM', { kind: 'IMAGE', url: 'https://evil.example/a.png' }))).toEqual(refusal(/Duncit media store/));
    expect(refused(() => checkAttachment('INSTAGRAM', { kind: 'FILE', url: `${CDN}/a.zip` }))).toEqual(refusal(/takes pdf here, not zip/));
    expect(refused(() => checkAttachment('INSTAGRAM', { kind: 'FILE', url: `${CDN}/noext` }))).toEqual(refusal(/not a file without an extension/));
  });
});

describe('canDeleteMessage', () => {
  const sent = { direction: 'OUT', status: 'SENT', external_id: '900', deleted_at: null };
  it('is only a sent message of ours, on a network whose API deletes them, once', () => {
    expect(canDeleteMessage('X', sent)).toBe(true);
    expect(canDeleteMessage('INSTAGRAM', sent)).toBe(false);
    expect(canDeleteMessage('YOUTUBE', sent)).toBe(false);
    expect(canDeleteMessage('X', { ...sent, direction: 'IN' })).toBe(false);
    expect(canDeleteMessage('X', { ...sent, status: 'FAILED' })).toBe(false);
    expect(canDeleteMessage('X', { ...sent, external_id: '' })).toBe(false);
    expect(canDeleteMessage('X', { ...sent, deleted_at: new Date() })).toBe(false);
  });
  it('offers delete on X alone', () => {
    expect(Object.entries(CHAT_CHANNELS).filter(([, rule]) => rule.can_delete).map(([platform]) => platform)).toEqual(['X']);
  });
});

describe('checkContent', () => {
  it('needs words, a file or a place', () => {
    expect(refused(() => checkContent({}, 'INSTAGRAM'))).toEqual(refusal(/Write the message first/));
    expect(refused(() => checkContent({ text: '  ' }, 'INSTAGRAM'))).toEqual(refusal(/Write the message first/));
    expect(refused(() => checkContent({ text: ' ', attachment: { kind: 'IMAGE', url: `${CDN}/a.png` } }, 'INSTAGRAM'))).toBeNull();
    expect(refused(() => checkContent({ location: { latitude: 12.9, longitude: 77.6 } }, 'X'))).toBeNull();
  });

  it('holds the words to the network’s length, also beside a file', () => {
    expect(limitOf('INSTAGRAM')).toBe(1000);
    expect(limitOf('THREADS')).toBe(1000);
    expect(refused(() => checkDmText('x'.repeat(2001), 'FACEBOOK'))).toEqual(refusal(/at most 2000/));
    expect(refused(() => checkContent({ text: 'x'.repeat(1001), attachment: { kind: 'IMAGE', url: `${CDN}/a.png` } }, 'INSTAGRAM'))).toEqual(refusal(/at most 1000/));
  });

  it('refuses a place that is not on the map, or named at length', () => {
    const place = (over: object) => refused(() => checkContent({ location: { latitude: 0, longitude: 0, ...over } }, 'X'));
    expect(place({ latitude: 90.1 })).toEqual(refusal(/not a place on the map/));
    expect(place({ longitude: -180.1 })).toEqual(refusal(/not a place on the map/));
    expect(place({ latitude: Number.NaN })).toEqual(refusal(/not a place on the map/));
    expect(place({ label: 'x'.repeat(201) })).toEqual(refusal(/at most 200/));
    expect(place({ latitude: -90, longitude: 180, label: 'Cubbon Park' })).toBeNull();
  });
});

describe('contactsIn', () => {
  it('reads each email and ten-digit phone once, as the keys leads are matched by', () => {
    expect(contactsIn('Call +91 98765 43210 or 9876543210, mail Asha.K@Duncit.com (or asha.k@duncit.com).')).toEqual({
      emails: ['asha.k@duncit.com'],
      phones: ['9876543210'],
    });
  });
  it('takes neither from words, a short number or an order id', () => {
    expect(contactsIn('Table for 4 at 7:30, order 12345678')).toEqual({ emails: [], phones: [] });
  });
});

describe('urlsIn', () => {
  it('finds each address once, without the punctuation after it', () => {
    expect(urlsIn('See https://duncit.com/pods, (http://a.in/b) and https://duncit.com/pods!')).toEqual(['https://duncit.com/pods', 'http://a.in/b']);
  });
  it('finds none in words or in a broken address', () => {
    expect(urlsIn('duncit.com is not a link here')).toEqual([]);
    expect(urlsIn('https://[oops')).toEqual([]);
  });
});

describe('profileOf', () => {
  it.each([
    ['https://www.instagram.com/Cafe.In/?hl=en', { platform: 'INSTAGRAM', handle: 'cafe.in' }],
    ['instagram.com/duncit', { platform: 'INSTAGRAM', handle: 'duncit' }],
    ['https://m.facebook.com/duncit', { platform: 'FACEBOOK', handle: 'duncit' }],
    ['https://twitter.com/@Duncit', { platform: 'X', handle: 'duncit' }],
    ['https://x.com/duncit', { platform: 'X', handle: 'duncit' }],
  ])('reads %s', (address, expected) => expect(profileOf(address)).toEqual(expected));

  it.each(['', 'duncit', 'https://linkedin.com/in/x', 'https://instagram.com/', 'https://instagram.com/a b', 'https://constructor/x', 'http://'])('reads nobody in "%s"', (address) =>
    expect(profileOf(address)).toBeNull()
  );
});

describe('periodOf', () => {
  const now = new Date('2026-11-30T20:00:00.000Z'); // 1 Dec, 1:30 am in Kolkata
  beforeAll(() => setAppTimeSettings({ time_zone: 'Asia/Kolkata' }));
  const of = (range: Parameters<typeof periodOf>[0]) => Object.values(periodOf(range, now)).map((at) => at.toISOString());

  it('counts days in the admin’s zone', () => {
    expect(of({ period: 'TODAY' })).toEqual(['2026-11-30T18:30:00.000Z', '2026-12-01T18:30:00.000Z']);
    expect(of({ period: 'YESTERDAY' })).toEqual(['2026-11-29T18:30:00.000Z', '2026-11-30T18:30:00.000Z']);
    expect(of({ period: 'LAST_7_DAYS' })).toEqual(['2026-11-24T18:30:00.000Z', '2026-12-01T18:30:00.000Z']);
    expect(of({ period: 'LAST_30_DAYS' })).toEqual(['2026-11-01T18:30:00.000Z', '2026-12-01T18:30:00.000Z']);
    expect(of({ period: 'ALL' })).toEqual(['1970-01-01T00:00:00.000Z', '2026-12-01T18:30:00.000Z']);
  });

  it('takes the last custom day whole, and refuses a missing, broken or backwards range', () => {
    expect(of({ period: 'CUSTOM', from: '2026-11-10', to: '2026-11-10' })).toEqual(['2026-11-09T18:30:00.000Z', '2026-11-10T18:30:00.000Z']);
    expect(refused(() => periodOf({ period: 'CUSTOM' }, now))).toEqual(refusal(/from: pick a date/));
    expect(refused(() => periodOf({ period: 'CUSTOM', from: '2026-11-10', to: '10/11/2026' }, now))).toEqual(refusal(/to: pick a date/));
    expect(refused(() => periodOf({ period: 'CUSTOM', from: '2026-13-45', to: '2026-11-10' }, now))).toEqual(refusal(/from: pick a date/));
    expect(refused(() => periodOf({ period: 'CUSTOM', from: '2026-11-11', to: '2026-11-10' }, now))).toEqual(refusal(/before the first/));
  });

  it('is measured from now when no time is given', () => {
    const { from, to } = periodOf({ period: 'TODAY' });
    expect(from.getTime()).toBeLessThanOrEqual(Date.now());
    expect(to.getTime()).toBeGreaterThan(Date.now());
  });
});

describe('personOf', () => {
  const chat = (participant: object) => ({ participant: { external_id: '7', username: '', name: '', ...participant } }) as unknown as SocialConversationDoc;
  it('is their name, else their handle, else their id', () => {
    expect(personOf(chat({ name: 'Asha', username: 'asha' }))).toBe('Asha');
    expect(personOf(chat({ username: 'asha' }))).toBe('asha');
    expect(personOf(chat({}))).toBe('7');
  });
});
