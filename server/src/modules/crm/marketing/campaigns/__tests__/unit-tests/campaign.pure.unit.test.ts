jest.mock('@config/url-configs', () => ({
  getUrlConfigs: jest.fn(async () => ({
    websiteUrl: 'https://duncit.com',
    mwebUrl: 'https://mweb.duncit.com',
    partnersUrl: 'https://partners-app.duncit.com',
    adsUrl: 'not a url',
    serverUrl: 'https://server.duncit.com',
  })),
}));

import { tierLimit } from '@modules/platform/aisensy/aisensy.insights';
import { SETTINGS_DEFAULTS, type CampaignSettings } from '../../campaignSettings.model';
import { quietUntil } from '../../campaignSettings.service';
import { campaignSlug, isDuncitUrl, tagLink, utmFor } from '../../campaignUtm';
import { tooSoon, visitorFacts, visitorOf } from '../../campaignVisitor';
import { messageActions, type CampaignRow } from '../../campaignStore';
import { isAppChannel, isSocialChannel } from '../../campaign.types';
import { bodyMjml, cleanRichText, mergePerson, personValues, textToHtml, unknownVariables, variablesIn } from '../../email/email.content';
import { personalLinks, personalMessage } from '../../email/email.engine';
import { askInChunks, skipCounts, type Skipped } from '../../reach/reach.types';
import type { CampaignPerson } from '../../campaignPeople';

/** The parts of a campaign that are only rules: when it may go, what its links become, who really opened it, and what its text says. */

describe('quiet hours', () => {
  const settings = (over: Partial<CampaignSettings>): CampaignSettings => ({ ...SETTINGS_DEFAULTS, quiet_enabled: true, ...over });
  // Kolkata is five and a half hours ahead.
  const at = (time: string) => new Date(`2026-12-01T${time}:00+05:30`);

  it.each([
    ['20:59', null],
    ['21:00', '2026-12-02T09:00:00+05:30'],
    ['23:59', '2026-12-02T09:00:00+05:30'],
    ['00:00', '2026-12-01T09:00:00+05:30'],
    ['08:59', '2026-12-01T09:00:00+05:30'],
    ['09:00', null],
  ])('overnight, at %s', (time, until) => {
    expect(quietUntil(settings({ quiet_from: '21:00', quiet_to: '09:00' }), at(time))).toEqual(until === null ? null : new Date(until));
  });

  it.each([
    ['12:59', null],
    ['13:00', '2026-12-01T15:00:00+05:30'],
    ['14:59', '2026-12-01T15:00:00+05:30'],
    ['15:00', null],
  ])('inside one day, at %s', (time, until) => {
    expect(quietUntil(settings({ quiet_from: '13:00', quiet_to: '15:00' }), at(time))).toEqual(until === null ? null : new Date(until));
  });

  it('are nothing when they are off, or last no time', () => {
    expect(quietUntil(settings({ quiet_enabled: false }), at('23:00'))).toBeNull();
    expect(quietUntil(settings({ quiet_from: '09:00', quiet_to: '09:00' }), at('09:00'))).toBeNull();
    expect(quietUntil({ ...SETTINGS_DEFAULTS })).toBeNull();
  });
});

describe('link tags', () => {
  const utm = { source: 'email', medium: 'campaign', campaign: 'diwali' };

  it('name the channel, and the campaign by its words and its id', () => {
    expect(utmFor('WHATSAPP', 'Diwali: 50% OFF!', '1a2b3c4d-0000')).toEqual({ source: 'whatsapp', medium: 'campaign', campaign: 'diwali-50-off-1a2b3c' });
    expect(campaignSlug('!!!', 'abcdef-1')).toBe('abcdef');
    expect(campaignSlug(`${'word '.repeat(40)}`, 'abcdef12').length).toBeLessThanOrEqual(80);
  });

  it.each(['https://duncit.com/a', 'https://www.duncit.com/a', 'https://mweb.duncit.com/x', 'https://ecomm.duncit.com/y'])('%s is Duncit’s', async (url) => {
    expect(await isDuncitUrl(url)).toBe(true);
  });

  it.each(['https://example.com', 'https://notduncit.com', 'mailto:a@b.co', 'nonsense'])('%s is not', async (url) => {
    expect(await isDuncitUrl(url)).toBe(false);
  });

  it('are put on a Duncit page, beside what it has and never over a tag it carries', async () => {
    expect(await tagLink('https://duncit.com/pods?city=pune', utm)).toBe('https://duncit.com/pods?city=pune&utm_source=email&utm_medium=campaign&utm_campaign=diwali');
    expect(await tagLink('https://duncit.com/pods?utm_source=qr', utm)).toBe('https://duncit.com/pods?utm_source=qr&utm_medium=campaign&utm_campaign=diwali');
  });

  it('leave another site, and a campaign with none, alone', async () => {
    expect(await tagLink('https://example.com/a', utm)).toBe('https://example.com/a');
    expect(await tagLink('https://duncit.com/a', null)).toBe('https://duncit.com/a');
    expect(await tagLink('https://duncit.com/a', { ...utm, campaign: '' })).toBe('https://duncit.com/a');
  });
});

describe('who opened it', () => {
  const agent = (userAgent: string | null) => visitorFacts({ userAgent });

  it('a phone is a person, with its device', () => {
    expect(agent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1')).toMatchObject({ device_type: 'MOBILE', os: 'iOS', browser: 'Safari', machine: false });
  });

  it.each([
    ['Mozilla/5.0 (Windows NT 5.1; rv:11.0) Gecko Firefox/11.0 (via ggpht.com GoogleImageProxy)', 'Gmail'],
    ['YahooMailProxy; https://help.yahoo.com/kb/yahoo-mail-proxy-SLN28749.html', 'Yahoo Mail'],
  ])('%s is a person reading in %s, on a device nobody can see', (userAgent, browser) => {
    expect(agent(userAgent)).toEqual({ device_type: 'UNKNOWN', os: 'Unknown', browser, country: '', region: '', city: '', machine: false });
  });

  it.each(['Mozilla/5.0', '', null, 'facebookexternalhit/1.1', 'Barracuda Sentinel (EE)', 'python-requests/2.31', 'curl/8.0', 'Mozilla/5.0 (compatible; bingbot/2.0)'])('%p is a machine', (userAgent) => {
    expect(agent(userAgent).machine).toBe(true);
  });

  it('is read off a request, the first of several headers and the address behind the proxy', () => {
    const seen = visitorOf({ headers: { 'user-agent': ['curl/8.0', 'other'], 'x-forwarded-for': '8.8.8.8, 10.0.0.1' }, socket: { remoteAddress: '10.0.0.2' } } as never);
    expect(seen).toMatchObject({ machine: true, country: 'US' });
    expect(visitorOf({ headers: {}, socket: undefined } as never)).toMatchObject({ machine: true, country: '' });
  });

  it('nobody reads a message in its first three seconds', () => {
    const sent = new Date('2026-12-01T10:00:00Z');
    expect(tooSoon(sent, new Date('2026-12-01T10:00:02.999Z'))).toBe(true);
    expect(tooSoon(sent, new Date('2026-12-01T10:00:03Z'))).toBe(false);
    expect(tooSoon(null, sent)).toBe(false);
  });
});

describe('rich text', () => {
  it('keeps what the editor writes', () => {
    const html = '<h1>Hi</h1><p>One <strong>two</strong> <em>three</em><br><a href="https://duncit.com/a">four</a></p><ul><li>five</li></ul><img src="https://cdn.x/a.png" alt="A">';
    expect(cleanRichText(html)).toBe(html);
  });

  it('drops what could run, load or style on its own', () => {
    expect(cleanRichText('<p onclick="x()" style="color:red">Hi<script>alert(1)</script><style>p{}</style><iframe src="x"></iframe><!-- note --></p>')).toBe('<p>Hi</p>');
    expect(cleanRichText('<a href="javascript:alert(1)">x</a><img src="data:image/png;base64,AA" alt="y">')).toBe('<a>x</a><img alt="y">');
    expect(cleanRichText('<custom-tag>kept text</custom-tag>')).toBe('kept text');
  });

  it('lets a link be a variable, a mail address or a number', () => {
    expect(cleanRichText(`<a href='{{unsubscribe_url}}'>a</a><a href="mailto:a@b.co">b</a><a href="tel:+911">c</a>`)).toBe('<a href="{{unsubscribe_url}}">a</a><a href="mailto:a@b.co">b</a><a href="tel:+911">c</a>');
  });

  it('a tag that never closes is text, not a way in', () => {
    expect(cleanRichText('<p>a</p><img src=x onerror="alert(1)>')).toBe('<p>a</p>&lt;img src=x onerror="alert(1)>');
    expect(cleanRichText('1 < 2')).toBe('1 &lt; 2');
  });

  it('keeps a picture with nothing said about it, and a link that goes nowhere as plain text would', () => {
    expect(cleanRichText('<img src="https://x/a.png">')).toBe('<img src="https://x/a.png">');
    expect(cleanRichText('<a>here</a>')).toBe('<a>here</a>');
  });

  it('keeps an attribute inside its quotes', () => {
    expect(cleanRichText(`<img src="https://x/a.png" alt='say "hi" <b>'>`)).toBe('<img src="https://x/a.png" alt="say &quot;hi&quot; &lt;b>">');
  });
});

describe('plain text', () => {
  it('is paragraphs, with line breaks and its addresses as links', () => {
    expect(textToHtml('Hi there,\nsee https://duncit.com/a?x=1.\n\nBye')).toBe('<p>Hi there,<br>see <a href="https://duncit.com/a?x=1">https://duncit.com/a?x=1</a>.</p><p>Bye</p>');
  });

  it('says what it says: nothing in it is markup', () => {
    expect(textToHtml(`<b>it's</b> & more`)).toBe("<p>&lt;b&gt;it's&lt;/b&gt; &amp; more</p>");
  });
});

describe('the document', () => {
  it('is the MJML as written, with the preview line in its head', () => {
    expect(bodyMjml({ mode: 'MJML', body: '<mjml><mj-body></mj-body></mjml>', preheader: '' })).toBe('<mjml><mj-body></mj-body></mjml>');
    expect(bodyMjml({ mode: 'MJML', body: '<mjml><mj-body></mj-body></mjml>', preheader: ' A & B ' })).toBe('<mjml><mj-head><mj-preview>A &amp; B</mj-preview></mj-head><mj-body></mj-body></mjml>');
    expect(bodyMjml({ mode: 'MJML', body: '<mjml><mj-head><mj-title>T</mj-title></mj-head><mj-body></mj-body></mjml>', preheader: 'P $1' })).toBe(
      '<mjml><mj-head><mj-preview>P $1</mj-preview><mj-title>T</mj-title></mj-head><mj-body></mj-body></mjml>'
    );
  });

  it('is made of the text it was given', () => {
    expect(bodyMjml({ mode: 'TEXT', body: 'Hello', preheader: '' })).toContain('<p>Hello</p>');
    expect(bodyMjml({ mode: 'RICH', body: '<p>Hello</p><script>x</script>', preheader: '' })).toContain('<p>Hello</p></mj-text>');
  });
});

describe('what is said about the person', () => {
  const values = personValues({ first_name: 'Ana', last_name: '', city: 'Pune & more', state: '' });

  it('is filled, or falls back, escaped in HTML and plain in text', () => {
    expect(values.full_name).toBe('Ana');
    expect(mergePerson('Hi {{first_name}} {{ last_name | friend }} of {{city}}', values, 'TEXT')).toBe('Hi Ana friend of Pune & more');
    expect(mergePerson('{{city}} {{state|x<y}} {{state}}', values, 'HTML')).toBe('Pune &amp; more x&lt;y ');
  });

  it('leaves what it does not know, and a price that looks like a pattern', () => {
    expect(mergePerson('{{app_name}} {{first_name}}', { ...values, first_name: '$1 $& off' }, 'TEXT')).toBe('{{app_name}} $1 $& off');
  });

  it('is listed, and so is what nothing fills', () => {
    expect(variablesIn('{{first_name|x}} {{first_name}} {{offer}}')).toEqual(['first_name', 'offer']);
    expect(unknownVariables('{{first_name}} {{offer}} {{app_name}} {{offer}}', ['app_name'])).toEqual(['offer']);
  });
});

describe('one person’s message', () => {
  const doc = { campaign_id: 'c1', subject: 'Hi {{first_name}}', rendered_subject: '' };
  const html = '<a href="https://s/t/c/c1/0">x</a><img src="https://s/t/i/c1/2"><img src="https://s/t/o/c1"><a href="https://s/t/c/other/0">y</a>';

  it('carries their key on every tracked address of this campaign, and no other', () => {
    expect(personalLinks(html, 'c1', 'k')).toBe('<a href="https://s/t/c/c1/0?r=k">x</a><img src="https://s/t/i/c1/2?r=k"><img src="https://s/t/o/c1?r=k"><a href="https://s/t/c/other/0">y</a>');
  });

  it('has the rendered subject when there is one', () => {
    const values = personValues({ first_name: 'Ana', last_name: '', city: '', state: '' });
    expect(personalMessage(doc, '<p>{{first_name}}</p>', 'k', values)).toEqual({ subject: 'Hi Ana', html: '<p>Ana</p>' });
    expect(personalMessage({ ...doc, rendered_subject: 'Rendered' }, '', 'k', values).subject).toBe('Rendered');
  });
});

describe('what can be done with a message campaign', () => {
  const row = (state: CampaignRow['state'], over: Partial<CampaignRow> = {}) => ({ state, sent: 0, failed: 0, ...over });

  it.each([
    ['DRAFT', {}, ['EDIT', 'LAUNCH', 'DUPLICATE', 'DELETE']],
    ['SCHEDULED', {}, ['EDIT', 'LAUNCH', 'CANCEL', 'DUPLICATE']],
    ['SENDING', {}, ['PAUSE', 'CANCEL', 'DUPLICATE']],
    ['PAUSED', {}, ['RESUME', 'CANCEL', 'DUPLICATE']],
    ['SENT', { sent: 3 }, ['DUPLICATE']],
    ['SENT', { sent: 3, failed: 1 }, ['RETRY', 'DUPLICATE']],
    ['FAILED', { failed: 2 }, ['RETRY', 'DUPLICATE', 'DELETE']],
    ['FAILED', {}, ['DUPLICATE', 'DELETE']],
    ['CANCELLED', { sent: 1, failed: 1 }, ['DUPLICATE']],
  ] as const)('%s %p', (state, over, actions) => {
    expect(messageActions(row(state, over))).toEqual(actions);
  });
});

describe('small things', () => {
  it('channels know what they are', () => {
    expect([isAppChannel('POPUP'), isAppChannel('EMAIL'), isSocialChannel('X'), isSocialChannel('STATUS')]).toEqual([true, false, true, false]);
  });

  it('reasons are counted, most first and then by name', () => {
    const skip = (reason: Skipped['reason']): Skipped => ({ person: {} as CampaignPerson, address: '', name: '', reason });
    expect(skipCounts([skip('NO_EMAIL'), skip('OPTED_OUT'), skip('DUPLICATE'), skip('OPTED_OUT')])).toEqual([
      { reason: 'OPTED_OUT', count: 2 },
      { reason: 'DUPLICATE', count: 1 },
      { reason: 'NO_EMAIL', count: 1 },
    ]);
    expect(skipCounts([])).toEqual([]);
  });

  it('many things are asked about a few at a time, and answered as one list', async () => {
    const ids = Array.from({ length: 5_001 }, (_, index) => index);
    const ask = jest.fn((chunk: number[]) => Promise.resolve(chunk.map((id) => id * 2)));
    const answers = await askInChunks(ids, ask);
    expect(ask.mock.calls.map(([chunk]) => chunk.length)).toEqual([5_000, 1]);
    expect(answers).toEqual(ids.map((id) => id * 2));
    await expect(askInChunks([], ask)).resolves.toEqual([]);
  });

  it.each([
    ['TIER_1K', 1000],
    ['tier_250', 250],
    ['100K', 100_000],
    ['TIER_777', 777],
    ['TIER_UNLIMITED', null],
    ['', null],
  ])('%p lets a number write to %p people a day', (tier, limit) => {
    expect(tierLimit(tier)).toBe(limit);
  });
});
