import { Types } from 'mongoose';
import { byHandOf, isPersonKey, isWaivable, NOBODY_BY_HAND, personKey, standing } from '../../campaignByHand';
import { handPickedOf, keptByHand, cleanAudience } from '../../campaignAudience';
import { CAMPAIGN_AUDIENCE_KINDS, SKIP_REASONS } from '../../campaign.types';
import { CAMPAIGN_LIMITS } from '../../campaign.limits';
import type { CampaignPerson } from '../../campaignPeople';

const ID = '64b7f0c2a1e4c9d3f0a1b2c9';
const OTHER = '64b7f0c2a1e4c9d3f0a1b2d0';
const person = (over: Partial<CampaignPerson> = {}): CampaignPerson => ({
  type: 'USER',
  id: new Types.ObjectId(ID),
  name: 'Asha',
  first_name: 'Asha',
  last_name: '',
  city: '',
  state: '',
  area: '',
  emails: [],
  whatsapp: '919876500001',
  whatsapp_name: '',
  has_number: true,
  active: true,
  platforms: [],
  consent: null,
  ...over,
});

describe('who a person is', () => {
  it('is their record, and for a typed-in number the number', () => {
    expect(personKey(person())).toBe(`USER:${ID}`);
    // The number of somebody with a record is no part of it: it may change, and it may not be theirs to see.
    expect(personKey(person({ type: 'VENUE_LEAD', whatsapp: '' }))).toBe(`VENUE_LEAD:${ID}`);
    expect(personKey(person({ type: 'CONTACT', id: null }))).toBe('CONTACT:919876500001');
    expect(personKey(person({ type: 'CONTACT', id: null, whatsapp: '' }))).toBe('');
  });

  it.each([`USER:${ID}`, `WA_USER_LEAD:${ID}`, 'CONTACT:919876500001'])('%s is a key', (key) => {
    expect(isPersonKey(key)).toBe(true);
  });

  it.each(['', 'USER', 'USER:', `STRANGER:${ID}`, 'USER:asha@x.com', `USER:${ID}:x`, 'CONTACT:12345', 'CONTACT:1234567890123456'])('%p is not', (key) => {
    expect(isPersonKey(key)).toBe(false);
  });
});

describe('what is picked by hand', () => {
  it('is nobody until somebody is picked, and nobody on a campaign from before', () => {
    expect([NOBODY_BY_HAND.isRemoved(person()), NOBODY_BY_HAND.isForced(person())]).toEqual([false, false]);
    expect(byHandOf({ removed_people: null, forced_people: undefined }).isRemoved(person())).toBe(false);
    expect(keptByHand({})).toEqual({ removed: [], forced: [] });
  });

  it('never matches somebody who cannot be named', () => {
    const byHand = byHandOf({ removed_people: [''], forced_people: [''] });
    const nameless = person({ type: 'CONTACT', id: null, whatsapp: '' });
    expect([byHand.isRemoved(nameless), byHand.isForced(nameless)]).toEqual([false, false]);
  });

  it('names exactly the person it was picked for', () => {
    const byHand = byHandOf({ removed_people: [`USER:${ID}`], forced_people: [`USER:${OTHER}`] });
    expect([byHand.isRemoved(person()), byHand.isForced(person())]).toEqual([true, false]);
    expect(byHand.isForced(person({ id: new Types.ObjectId(OTHER) }))).toBe(true);
    expect(byHand.isRemoved(person({ type: 'HOST_LEAD' }))).toBe(false);
  });

  it('is kept and answered as it was asked', () => {
    const clean = cleanAudience({ kind: 'ALL_USERS', removed: [`USER:${ID}`, `USER:${ID}`], forced: [`USER:${OTHER}`] }, CAMPAIGN_AUDIENCE_KINDS);
    expect(clean).toMatchObject({ removed: [`USER:${ID}`], forced: [`USER:${OTHER}`] });
    expect(keptByHand(handPickedOf(clean))).toEqual({ removed: [`USER:${ID}`], forced: [`USER:${OTHER}`] });
  });

  it('holds nobody in both: taken out wins', () => {
    expect(cleanAudience({ kind: 'ALL_USERS', removed: [`USER:${ID}`], forced: [`USER:${ID}`] }, CAMPAIGN_AUDIENCE_KINDS)).toMatchObject({ removed: [`USER:${ID}`], forced: [] });
  });

  it.each(['removed', 'forced'] as const)('%s takes keys only, and only so many', (field) => {
    const refused = (message: string) => expect.objectContaining({ message, extensions: { code: 'BAD_USER_INPUT', field } });
    const give = (keys: (string | null)[]) => () => cleanAudience({ kind: 'ALL_USERS', [field]: keys }, CAMPAIGN_AUDIENCE_KINDS);
    expect(give(['asha@x.com'])).toThrow(refused('One of the people picked by hand is not a person of this audience'));
    expect(give([null])).toThrow(refused('One of the people picked by hand is not a person of this audience'));
    const many = Array.from({ length: CAMPAIGN_LIMITS.byHand + 1 }, () => `USER:${String(new Types.ObjectId())}`);
    expect(give(many)).toThrow(refused('Pick at most 1000 people by hand. To leave out more, use a list.'));
    expect(give(many.slice(1))()).toMatchObject({ [field]: many.slice(1) });
  });
});

describe('what somebody may be added over', () => {
  it('is never their own word, nor having nothing to be reached on', () => {
    expect(SKIP_REASONS.filter((reason) => !isWaivable(reason))).toEqual([
      'NO_EMAIL',
      'NO_NUMBER',
      'INVALID_NUMBER',
      'MISSING_VARIABLE',
      'DUPLICATE',
      'OPTED_OUT',
      'NO_CONSENT',
      'DO_NOT_CAMPAIGN',
      'EARLIER_RUN',
      'NO_ACCOUNT',
      'ACCOUNT_INACTIVE',
      'REMOVED',
      'CANCELLED',
    ]);
  });

  it('leaves the next reason standing', () => {
    expect(standing([false, null, undefined], false)).toBeNull();
    expect(standing([false, 'WEEKLY_CAP'], false)).toBe('WEEKLY_CAP');
    expect(standing(['WEEKLY_CAP'], true)).toBeNull();
    expect(standing(['EXCLUDED', 'NOT_ON_WHATSAPP', 'DO_NOT_CAMPAIGN'], true)).toBe('DO_NOT_CAMPAIGN');
  });
});
