import { describe, expect, it } from 'vitest';

import {
  campaignAboutFacts,
  campaignClickedLinks,
  campaignEventDevice,
  campaignEventPlace,
  campaignEventSource,
  campaignFactText,
  campaignNotice,
  campaignOutcome,
  campaignRecipientFacts,
  campaignRowLine,
  campaignStory,
  campaignSummaryTiles,
  type CampaignEventLike,
  type CampaignRecipientLike,
  type CampaignTranslate,
} from '../src';

const at = (minute: number) => `2026-11-20T10:${String(minute).padStart(2, '0')}:00.000Z`;

/** A translator that shows what it was asked: the key's last part, the count and the values. */
const say: CampaignTranslate = (key, options) => [key.split('.').at(-1), options?.count, ...Object.values(options?.vars ?? {})].filter((part) => part !== undefined).join(' ');

const recipient = (over: Partial<CampaignRecipientLike> = {}): CampaignRecipientLike => ({
  person_type: 'USER',
  address: 'asha@example.com',
  status: 'SENT',
  reason_code: null,
  reason: '',
  sent_at: at(1),
  delivered_at: null,
  opened_at: null,
  open_count: 0,
  clicked_at: null,
  click_count: 0,
  replied_at: null,
  dismissed_at: null,
  unsubscribed_at: null,
  conversions: 0,
  revenue: 0,
  cost: 0,
  created_at: at(0),
  ...over,
});

const event = (id: string, kind: string, minute: number, over: Partial<CampaignEventLike> = {}): CampaignEventLike => ({
  id,
  kind,
  source: '',
  at: at(minute),
  url: '',
  platform: '',
  device_type: '',
  os: '',
  browser: '',
  country: '',
  region: '',
  city: '',
  ...over,
});

describe('the facts of one person’s part', () => {
  const ids = (row: CampaignRecipientLike, channel: string) => campaignRecipientFacts(row, channel).map((fact) => fact.id);

  it('an email: no reply, no cost, nothing to close', () => {
    expect(ids(recipient(), 'EMAIL')).toEqual([
      'address', 'person', 'added', 'sent', 'delivered', 'opened', 'opens', 'clicked', 'clicks', 'unsubscribed', 'conversions', 'revenue',
    ]);
  });

  it('a WhatsApp message also has a reply and a cost', () => {
    expect(ids(recipient(), 'WHATSAPP')).toEqual([
      'address', 'person', 'added', 'sent', 'delivered', 'opened', 'opens', 'clicked', 'clicks', 'replied', 'unsubscribed', 'conversions', 'revenue', 'cost',
    ]);
  });

  it('a popup is seen and closed, on an account that has no address; it is not delivered and nobody unsubscribes from it', () => {
    const account = recipient({ address: '' });
    expect(ids(account, 'POPUP')).toEqual(['person', 'added', 'sent', 'opened', 'opens', 'clicked', 'clicks', 'dismissed', 'conversions', 'revenue']);
    expect(ids(account, 'NOTIFICATION')).toEqual(['person', 'added', 'sent', 'delivered', 'opened', 'opens', 'clicked', 'clicks', 'conversions', 'revenue']);
    expect(ids({ ...account, status: 'SKIPPED', sent_at: null }, 'STATUS')).toEqual(['person', 'added']);
  });

  it('an address is called what it is on that channel', () => {
    const address = (channel: string) => campaignRecipientFacts(recipient(), channel).find((fact) => fact.id === 'address')?.labelKey;
    expect(address('EMAIL')).toBe('campaignHistory.fact.email');
    expect(address('WHATSAPP')).toBe('campaignHistory.fact.number');
    // One is never expected there, but what was recorded is said.
    expect(address('POPUP')).toBe('campaignHistory.fact.address');
  });

  it('somebody left out, waiting or failed has only who they are', () => {
    for (const status of ['SKIPPED', 'PENDING', 'SENDING', 'FAILED']) {
      expect(ids(recipient({ status, sent_at: null }), 'EMAIL')).toEqual(['address', 'person', 'added']);
    }
  });

  it('what did happen is said even where it should not be possible', () => {
    expect(ids(recipient({ status: 'FAILED', replied_at: at(5), cost: 0.8 }), 'EMAIL')).toEqual(['address', 'person', 'added', 'sent', 'replied', 'cost']);
  });

  it('counts and amounts are never blank, and each value keeps how it reads', () => {
    const facts = Object.fromEntries(
      campaignRecipientFacts(recipient({ person_type: 'VENUE_LEAD', opened_at: at(3), open_count: 2, revenue: 499.5 }), 'WHATSAPP').map((fact) => [fact.id, fact]),
    );
    expect(facts.person).toEqual({ id: 'person', labelKey: 'campaignHistory.fact.person', kind: 'label', value: 'campaignHistory.person.venueLead' });
    expect(facts.opened).toEqual({ id: 'opened', labelKey: 'campaignHistory.fact.read', kind: 'date', value: at(3) });
    expect(facts.opens).toEqual({ id: 'opens', labelKey: 'campaignHistory.fact.reads', kind: 'count', value: 2 });
    expect(facts.clicks.value).toBe(0);
    expect(facts.clicked.value).toBeNull();
    expect(facts.revenue).toEqual({ id: 'revenue', labelKey: 'campaignHistory.fact.revenue', kind: 'money', value: 499.5 });
    expect(facts.cost.value).toBe(0);
  });

  it('an address nobody has is blank, not missing', () => {
    expect(campaignRecipientFacts(recipient({ status: 'SKIPPED', address: '' }), 'EMAIL')[0]).toEqual({ id: 'address', labelKey: 'campaignHistory.fact.email', kind: 'text', value: null });
  });

  it('each reads the way its surface writes it', () => {
    const words = { t: (key: string) => `t(${key})`, dateTime: (iso: string) => (iso === 'never' ? '' : `on ${iso}`), money: (amount: number) => `₹${amount}` };
    const text = (kind: 'text' | 'label' | 'date' | 'count' | 'money', value: string | number | null) => campaignFactText({ id: 'x', labelKey: 'x', kind, value }, words);
    expect(text('text', 'asha@example.com')).toBe('asha@example.com');
    expect(text('label', 'campaignHistory.person.user')).toBe('t(campaignHistory.person.user)');
    expect(text('date', at(2))).toBe(`on ${at(2)}`);
    expect(text('date', 'never')).toBe('—');
    expect(text('count', 0)).toBe('0');
    expect(text('money', 12)).toBe('₹12');
    expect(text('text', null)).toBe('—');
  });
});

describe('somebody it did not reach', () => {
  const notice = (over: Partial<CampaignRecipientLike>) => campaignNotice(recipient(over), say);

  it('says why they were left out, in the words of the reason or what was said', () => {
    expect(notice({ status: 'SKIPPED', reason_code: 'OPTED_OUT', reason: 'ignored' })).toEqual({ tone: 'warning', text: 'leftOut optedOut' });
    expect(notice({ status: 'SKIPPED', reason_code: null, reason: 'No name on the account' })).toEqual({ tone: 'warning', text: 'leftOut No name on the account' });
    expect(notice({ status: 'SKIPPED' })).toEqual({ tone: 'warning', text: 'leftOut unknown' });
  });

  it('says why it failed, when that is known', () => {
    expect(notice({ status: 'FAILED', reason: '550 mailbox full' })).toEqual({ tone: 'error', text: 'failed 550 mailbox full' });
    expect(notice({ status: 'FAILED' })).toEqual({ tone: 'error', text: 'failedNoReason' });
  });

  it('says when it is still to be sent, and nothing once it was', () => {
    expect(notice({ status: 'PENDING' })).toEqual({ tone: 'info', text: 'waiting' });
    expect(notice({ status: 'SENDING' })).toEqual({ tone: 'info', text: 'waiting' });
    expect(notice({ status: 'SENT' })).toBeNull();
    expect(notice({ status: 'BLOCKED' })).toBeNull();
  });
});

describe('a campaign’s line in the list', () => {
  const words = { t: say, dateTime: (iso: string) => iso.slice(11, 16), money: String };
  const line = (over: Partial<CampaignRecipientLike>, channel = 'EMAIL') => campaignRowLine(recipient(over), channel, words);

  it('is the channel and when it was sent, or added while it was not', () => {
    expect(line({})).toBe('email · 10:01');
    expect(line({ status: 'PENDING', sent_at: null })).toBe('email · 10:00');
  });

  it('counts what they did, in the words of the channel', () => {
    expect(line({ open_count: 3, click_count: 2 })).toBe('email · 10:01 · openedTimes 3 · clickedTimes 2');
    expect(line({ open_count: 1 }, 'WHATSAPP')).toBe('whatsapp · 10:01 · readTimes 1');
    expect(line({ open_count: 2 }, 'POPUP')).toBe('popup · 10:01 · seenTimes 2');
  });

  it('gives the reason of somebody left out, and of nobody else', () => {
    expect(line({ status: 'SKIPPED', sent_at: null, reason_code: 'NO_DEVICE' }, 'NOTIFICATION')).toBe('notification · 10:00 · noDevice');
    expect(line({ status: 'SKIPPED', sent_at: null })).toBe('email · 10:00');
    expect(line({ status: 'FAILED', sent_at: null, reason: '550 mailbox full' })).toBe('email · 10:00');
  });
});

describe('how far somebody got', () => {
  const outcome = (over: Partial<CampaignRecipientLike>, channel = 'EMAIL') => campaignOutcome(recipient(over), channel)?.labelKey ?? null;

  it('is the furthest step, however many came before it', () => {
    const everything = { delivered_at: at(2), opened_at: at(3), clicked_at: at(4), dismissed_at: at(4), replied_at: at(5), conversions: 1, unsubscribed_at: at(6) };
    expect(outcome(everything)).toBe('campaignHistory.event.unsubscribed');
    expect(outcome({ ...everything, unsubscribed_at: null })).toBe('campaignHistory.event.converted');
    expect(outcome({ ...everything, unsubscribed_at: null, conversions: 0 })).toBe('campaignHistory.event.replied');
    expect(outcome({ delivered_at: at(2), opened_at: at(3), clicked_at: at(4) })).toBe('campaignHistory.event.clicked');
    expect(outcome({ dismissed_at: at(4), opened_at: at(3) }, 'POPUP')).toBe('campaignHistory.event.dismissed');
    expect(outcome({ opened_at: at(3) })).toBe('campaignHistory.event.opened');
    expect(outcome({ opened_at: at(3) }, 'WHATSAPP')).toBe('campaignHistory.event.read');
    expect(outcome({ delivered_at: at(2) }, 'WHATSAPP')).toBe('campaignHistory.event.delivered');
  });

  it('is nothing for a message that was only sent: an email is "delivered" the moment it is', () => {
    expect(outcome({ delivered_at: at(1) })).toBeNull();
    expect(outcome({})).toBeNull();
  });

});

describe('the campaign itself', () => {
  const of = (over = {}) => campaignAboutFacts({ description: 'Quiet members', audience: { kind: 'LIST', name: 'Pune members' }, created_by: 'Ravi', started_at: at(1), sent_at: at(4), ...over });

  it('who it was for, when it ran and who made it, and nothing it does not have', () => {
    expect(of().map((fact) => [fact.id, fact.kind, fact.value])).toEqual([
      ['audience', 'text', 'Pune members'],
      ['started', 'date', at(1)],
      ['finished', 'date', at(4)],
      ['createdBy', 'text', 'Ravi'],
      ['description', 'text', 'Quiet members'],
    ]);
    expect(of({ scheduled_at: at(0), ends_at: at(30), error: 'Refused' }).map((fact) => fact.id)).toEqual(['audience', 'scheduled', 'started', 'finished', 'ends', 'createdBy', 'description', 'problem']);
    expect(of({ description: '', created_by: '', started_at: null, sent_at: undefined }).map((fact) => fact.id)).toEqual(['audience']);
  });

  it('an audience with no name of its own is said by what it is', () => {
    expect(of({ audience: { kind: 'SUBSCRIBERS', name: '' } })[0]).toEqual({ id: 'audience', labelKey: 'campaignHistory.about.audience', kind: 'label', value: 'campaignHistory.audience.subscribers' });
  });
});

describe('the figures over the list', () => {
  const words = { t: say, dateTime: (iso: string) => iso.slice(11, 16), money: (amount: number) => '₹' + amount };
  const figures = { campaigns: 5, sent: 3, opened: 2, clicked: 1, unsubscribed: 1, conversions: 2, revenue: 1499, last_at: at(9) };

  it('say how many, what share of the sent ones, what came of it and when the last was', () => {
    expect(campaignSummaryTiles(figures, words).map((tile) => [tile.id, tile.label, tile.value, tile.hint])).toEqual([
      ['campaigns', 'campaigns', '5', 'sentCount 3'],
      ['opened', 'opened', '2', 'ofSent 67'],
      ['clicked', 'clicked', '1', 'ofSent 33'],
      ['unsubscribed', 'unsubscribed', '1', ''],
      ['conversions', 'conversions', '2', ''],
      ['revenue', 'revenue', '₹1499', ''],
      ['last', 'last', '10:09', ''],
    ]);
  });

  it('claim no share of nothing, and no last campaign before the first', () => {
    const tiles = campaignSummaryTiles({ campaigns: 1, sent: 0, opened: 0, clicked: 0, unsubscribed: 0, conversions: 0, revenue: 0, last_at: null }, words);
    expect(tiles.map((tile) => tile.hint)).toEqual(['sentCount 0', '', '', '', '', '', '']);
    expect(tiles.at(-1)?.value).toBe('—');
  });
});

describe('everything they did', () => {
  it('each event in order, with the sending before it', () => {
    const story = campaignStory(recipient({ delivered_at: at(2), opened_at: at(3) }), [event('e2', 'CLICKED', 6), event('e0', 'DELIVERED', 2), event('e1', 'OPENED', 3)], 'WHATSAPP');
    expect(story.map((item) => [item.id, item.kind, item.view.labelKey, item.at])).toEqual([
      ['SENT', 'SENT', 'campaignHistory.event.sent', at(1)],
      ['e0', 'DELIVERED', 'campaignHistory.event.delivered', at(2)],
      ['e1', 'OPENED', 'campaignHistory.event.read', at(3)],
      ['e2', 'CLICKED', 'campaignHistory.event.clicked', at(6)],
    ]);
    expect(story[0].event).toBeNull();
    expect(story[3].event).toEqual(event('e2', 'CLICKED', 6));
  });

  it('what only their own row remembers is told too, once', () => {
    const row = recipient({ delivered_at: at(1), opened_at: at(4), clicked_at: at(4), replied_at: at(6), dismissed_at: at(7), unsubscribed_at: at(8) });
    const story = campaignStory(row, [event('c1', 'CLICKED', 4), event('c2', 'CLICKED', 5)], 'EMAIL');
    // Opened and clicked in the same minute: the pictures were blocked, so the click is the opening.
    expect(story.map((item) => item.id)).toEqual(['SENT', 'DELIVERED', 'OPENED', 'c1', 'c2', 'REPLIED', 'DISMISSED', 'UNSUBSCRIBED']);
  });

  it('seeing a popup is its opening, so it is not told twice', () => {
    const story = campaignStory(recipient({ opened_at: at(3) }), [event('v1', 'VIEWED', 3), event('x1', 'DISMISSED', 3)], 'POPUP');
    expect(story.map((item) => item.id)).toEqual(['SENT', 'v1', 'x1']);
    expect(story[1].view.labelKey).toBe('campaignHistory.event.seen');
  });

  it('an event of a kind this build does not know comes last of its moment', () => {
    const story = campaignStory(recipient(), [event('n1', 'SHARED', 5), event('u1', 'UNSUBSCRIBED', 5)], 'EMAIL');
    expect(story.map((item) => item.id)).toEqual(['SENT', 'u1', 'n1']);
    expect(story[2].view.labelKey).toBe('campaignHistory.unknown');
  });

  it('is empty for somebody it was never sent to', () => {
    expect(campaignStory(recipient({ status: 'SKIPPED', sent_at: null }), [], 'EMAIL')).toEqual([]);
  });
});

describe('the links they followed', () => {
  it('each once, in the order they first did, with how often and when last', () => {
    const clicks = [
      event('1', 'CLICKED', 4, { url: 'https://duncit.com/pods' }),
      event('2', 'CLICKED', 9, { url: 'https://duncit.com/clubs' }),
      event('3', 'CLICKED', 12, { url: 'https://duncit.com/pods' }),
      // Out of order, as two devices can report it.
      event('4', 'CLICKED', 6, { url: 'https://duncit.com/pods' }),
      event('5', 'OPENED', 3, { url: 'https://duncit.com/pixel' }),
      event('6', 'CLICKED', 14),
    ];
    expect(campaignClickedLinks(clicks)).toEqual([
      { url: 'https://duncit.com/pods', clicks: 3, last_at: at(12) },
      { url: 'https://duncit.com/clubs', clicks: 1, last_at: at(9) },
    ]);
    expect(campaignClickedLinks([])).toEqual([]);
  });
});

describe('what it was done on, where, and how it is known', () => {
  const t = (key: string) => key.split('.').at(-1) ?? '';
  const device = (over: Partial<CampaignEventLike>) => campaignEventDevice(event('e', 'OPENED', 1, over), t);

  it('names the device, the system and the browser it knows', () => {
    expect(device({ device_type: 'MOBILE', os: 'Android', browser: 'Chrome' })).toBe('phone · Android · Chrome');
    expect(device({ platform: 'IOS', device_type: 'TABLET', os: 'iOS' })).toBe('ios · tablet · iOS');
    expect(device({ device_type: 'DESKTOP', os: 'Windows', browser: 'Edge' })).toBe('computer · Windows · Edge');
  });

  it('leaves out what could not be told, and never says one thing twice', () => {
    expect(device({ device_type: 'UNKNOWN', os: 'Unknown', browser: 'Gmail' })).toBe('Gmail');
    expect(device({ os: 'Android', browser: 'Android' })).toBe('Android');
    expect(device({ device_type: 'UNKNOWN', os: 'Unknown', browser: 'Unknown' })).toBe('');
    expect(device({})).toBe('');
  });

  it('places it as closely as is known', () => {
    expect(campaignEventPlace(event('e', 'OPENED', 1, { city: 'Pune', region: 'MH', country: 'IN' }))).toBe('Pune, MH, IN');
    expect(campaignEventPlace(event('e', 'OPENED', 1, { country: 'IN' }))).toBe('IN');
    expect(campaignEventPlace(event('e', 'OPENED', 1))).toBe('');
  });

  it('says how it is known, but not of a link somebody followed, or when it cannot', () => {
    const source = (code: string) => campaignEventSource(event('e', 'OPENED', 1, { source: code }), say);
    expect(source('PIXEL')).toBe('from pixel');
    expect(source('MAIL_APP')).toBe('from mailApp');
    expect(source('LINK')).toBe('');
    expect(source('CARRIER_PIGEON')).toBe('');
    expect(source('')).toBe('');
  });
});
