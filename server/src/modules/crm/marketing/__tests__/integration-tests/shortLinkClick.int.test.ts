import express from 'express';
import request from 'supertest';
import { shortLinkService } from '../../shortLink.service';
import { shortLinkClickService } from '../../shortLinkClick.service';
import { buildShortLinkRouter } from '../../shortLink.router';
import { ShortLinkClickModel } from '../../shortLinkClick.model';

const base = {
  label: 'Diwali pod push',
  destination_url: 'https://mweb.duncit.com/club/c1/pod/p1',
  source: 'INSTAGRAM' as const,
  medium: 'SOCIAL' as const,
};

const ANDROID_CHROME =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const IPHONE_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

const newLink = () => shortLinkService.create(base, null);

const click = (
  linkId: string,
  code: string,
  over: Partial<Parameters<typeof shortLinkClickService.record>[0]> = {},
) =>
  shortLinkClickService.record({
    clickId: `c-${Math.random().toString(36).slice(2)}`,
    code,
    shortLinkId: linkId,
    referrer: 'https://www.instagram.com/p/1',
    userAgent: ANDROID_CHROME,
    forwardedFor: '103.21.244.0',
    ...over,
  });

describe('shortLinkClickService.record', () => {
  it('resolves the platform, device and location of a click', async () => {
    const link = await newLink();
    await click(link.id, link.code);

    const doc = await ShortLinkClickModel.findOne({ code: link.code }).exec();
    expect(doc?.platform).toBe('Instagram');
    expect(doc?.referrer_host).toBe('instagram.com');
    expect(doc?.device_type).toBe('MOBILE');
    expect(doc?.os).toBe('Android');
    expect(doc?.browser).toBe('Chrome');
    expect(doc?.country).toBe('US');
    expect(doc?.city).toBeTruthy();
  });

  // The address is a personal identifier; the hash is enough to spot a repeat
  // visitor and useless for anything else.
  it('stores a hash of the address and never the address', async () => {
    const link = await newLink();
    await click(link.id, link.code);

    const doc = await ShortLinkClickModel.findOne({ code: link.code }).exec();
    expect(doc?.ip_hash).toHaveLength(64);
    expect(doc?.ip_hash).not.toContain('103.21.244');
    expect(JSON.stringify(doc?.toObject())).not.toContain('103.21.244.0');
  });

  it('records a click that carries no referrer at all as Direct', async () => {
    const link = await newLink();
    await click(link.id, link.code, { referrer: null, userAgent: IPHONE_SAFARI });

    const doc = await ShortLinkClickModel.findOne({ code: link.code }).exec();
    expect(doc?.platform).toBe('Direct');
    expect(doc?.referrer_host).toBeNull();
    expect(doc?.os).toBe('iOS');
  });
});

describe('shortLinkClickService.stats', () => {
  it('counts clicks, visitors and countries, and breaks them down', async () => {
    const link = await newLink();
    await click(link.id, link.code);
    await click(link.id, link.code);
    await click(link.id, link.code, {
      referrer: 'https://t.co/abc',
      userAgent: IPHONE_SAFARI,
      forwardedFor: '8.8.8.8',
    });

    const stats = await shortLinkClickService.stats(link.id);
    expect(stats.total_clicks).toBe(3);
    // Two of the three came from the same address.
    expect(stats.unique_visitors).toBe(2);
    expect(stats.countries_reached).toBe(1);

    expect(stats.platforms).toEqual([
      { label: 'Instagram', count: 2 },
      { label: 'X (Twitter)', count: 1 },
    ]);
    expect(stats.oses).toEqual([
      { label: 'Android', count: 2 },
      { label: 'iOS', count: 1 },
    ]);
    expect(stats.devices[0]).toEqual({ label: 'MOBILE', count: 3 });
    expect(stats.daily.at(-1)?.count).toBe(3);
  });

  it('reports zeroes for a link nobody has followed', async () => {
    const link = await newLink();
    const stats = await shortLinkClickService.stats(link.id);
    expect(stats.total_clicks).toBe(0);
    expect(stats.unique_visitors).toBe(0);
    expect(stats.countries_reached).toBe(0);
    expect(stats.daily).toEqual([]);
    expect(stats.platforms).toEqual([]);
  });

  // A lookup that could not place the visitor is "unknown", not a country.
  it('does not count an unresolved location as a country or a visitor', async () => {
    const link = await newLink();
    await click(link.id, link.code, { forwardedFor: '127.0.0.1', remoteAddress: null });

    const stats = await shortLinkClickService.stats(link.id);
    expect(stats.total_clicks).toBe(1);
    expect(stats.countries_reached).toBe(0);
    expect(stats.countries).toEqual([{ label: 'Unknown', count: 1 }]);
  });
});

describe('a click we could not place', () => {
  it('records no address hash and no location at all', async () => {
    const link = await newLink();
    await click(link.id, link.code, {
      referrer: null,
      forwardedFor: null,
      remoteAddress: null,
    });

    const doc = await ShortLinkClickModel.findOne({ code: link.code }).exec();
    expect(doc?.ip_hash).toBeNull();
    expect(doc?.country).toBeNull();

    // And the table renders it without inventing values.
    const page = await shortLinkClickService.table(link.id);
    expect(page.rows[0]).toMatchObject({
      referrer_host: null,
      country: null,
      region: null,
      city: null,
      platform: 'Direct',
    });
  });
});

describe('shortLinkClickService.table', () => {
  it('pages the clicks of one link only, never another link', async () => {
    const link = await newLink();
    const other = await newLink();
    await click(link.id, link.code);
    await click(other.id, other.code);

    const page = await shortLinkClickService.table(link.id);
    expect(page.total).toBe(1);
    expect(page.rows[0].platform).toBe('Instagram');
    expect(page.rows[0].city).toBeTruthy();
  });

  it('filters by device and searches by place', async () => {
    const link = await newLink();
    await click(link.id, link.code);
    // A crawler that arrived with no referrer — so it is neither a phone nor
    // an Instagram click, and both narrowings below have something to exclude.
    await click(link.id, link.code, { userAgent: 'Googlebot/2.1', referrer: null });

    const bots = await shortLinkClickService.table(link.id, {
      filters: [{ field: 'device_type', op: 'eq', value: 'BOT' }],
    });
    expect(bots.total).toBe(1);

    const searched = await shortLinkClickService.table(link.id, { search: 'instagram' });
    expect(searched.total).toBe(1);
  });
});

describe('shortLinkService.visit — a landing that skipped the redirect', () => {
  it('mints the click, counts it on the link, and stamps LANDED', async () => {
    const link = await newLink();
    const clickId = await shortLinkService.visit(link.code, {
      referrer: 'https://www.instagram.com/p/1',
      userAgent: ANDROID_CHROME,
      forwardedFor: '103.21.244.0',
    });
    expect(clickId).toBeTruthy();

    const doc = await ShortLinkClickModel.findOne({ click_id: clickId }).exec();
    expect(doc?.platform).toBe('Instagram');
    expect(doc?.journey.map((entry) => entry.step)).toEqual(['LANDED']);

    const reread = await shortLinkService.byId(link.id);
    expect(reread.click_count).toBe(1);
    expect(reread.first_clicked_at).not.toBeNull();
  });

  it('mints nothing for an unknown or retired code', async () => {
    expect(await shortLinkService.visit('zzzzzzzz', {})).toBeNull();
    const link = await newLink();
    await shortLinkService.setActive(link.id, false);
    expect(await shortLinkService.visit(link.code, {})).toBeNull();
  });
});

describe('the public /r/v landing report', () => {
  const app = express();
  app.use('/r', buildShortLinkRouter());

  it('stamps LANDED for a click that came through the redirect', async () => {
    const link = await newLink();
    const resolved = await request(app).get(`/r/${link.code}`);
    const dlc = new URL(resolved.headers.location).searchParams.get('dlc') as string;
    await new Promise((resolve) => setTimeout(resolve, 50));

    const res = await request(app).get('/r/v').query({ dlc });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ click_id: dlc });
    expect(res.headers['access-control-allow-origin']).toBe('*');

    const doc = await ShortLinkClickModel.findOne({ click_id: dlc }).exec();
    expect(doc?.journey.map((entry) => entry.step)).toEqual(['LANDED']);
  });

  // The fix for "maine link banaya par track hi nahi hua": the destination
  // recognises the dl code even when the redirect never happened.
  it('mints a click from the code when the redirect was skipped', async () => {
    const link = await newLink();
    const res = await request(app)
      .get('/r/v')
      .query({ dl: link.code, dr: 'https://www.instagram.com/p/1' })
      .set('user-agent', ANDROID_CHROME)
      .set('x-forwarded-for', '103.21.244.0');

    expect(res.status).toBe(200);
    expect(res.body.click_id).toBeTruthy();

    const doc = await ShortLinkClickModel.findOne({ click_id: res.body.click_id }).exec();
    expect(doc?.platform).toBe('Instagram');
    expect(doc?.journey.map((entry) => entry.step)).toEqual(['LANDED']);
    expect((await shortLinkService.byId(link.id)).click_count).toBe(1);
  });

  it('mints a click from a path of your own too', async () => {
    const link = await shortLinkService.create({ ...base, code: 'diwali-sale' }, null);
    const res = await request(app).get('/r/v').query({ dl: 'diwali-sale' });
    expect(res.body.click_id).toBeTruthy();
    expect((await shortLinkService.byId(link.id)).click_count).toBe(1);
  });

  // Resilient to a stored id that no longer resolves (a wiped collection):
  // the code still lands somewhere real.
  it('falls back from an unknown click id to the code', async () => {
    const link = await newLink();
    const res = await request(app).get('/r/v').query({ dlc: 'gone-id', dl: link.code });
    expect(res.body.click_id).toBeTruthy();
    expect(res.body.click_id).not.toBe('gone-id');
  });

  it('records nothing for unknown markers, garbage, or nothing at all', async () => {
    expect((await request(app).get('/r/v').query({ dl: 'zzzzzzzz' })).body).toEqual({
      click_id: null,
    });
    expect((await request(app).get('/r/v').query({ dl: 'Not code-shaped!' })).body).toEqual({
      click_id: null,
    });
    expect((await request(app).get('/r/v')).body).toEqual({ click_id: null });
    expect((await request(app).get('/r/v').query({ dlc: ['a', 'b'] })).body).toEqual({
      click_id: null,
    });
  });

  it('answers null rather than leaking when the lookup blows up', async () => {
    const visit = jest
      .spyOn(shortLinkService, 'visit')
      .mockRejectedValue(new Error('mongo is down'));
    const res = await request(app).get('/r/v').query({ dl: 'aB3xY9Zq' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ click_id: null });
    expect(res.text).not.toMatch(/mongo/i);
    visit.mockRestore();
  });
});

describe('the public /r/:code route records the click', () => {
  const app = express();
  app.use('/r', buildShortLinkRouter());

  it('keeps the original referrer the website forwarded', async () => {
    const link = await newLink();
    const res = await request(app)
      .get(`/r/${link.code}`)
      .query({ dr: 'https://www.instagram.com/p/1' })
      .set('user-agent', ANDROID_CHROME)
      .set('x-forwarded-for', '103.21.244.0');

    expect(res.status).toBe(302);

    // Recording is deliberately not awaited by the handler, so give it a tick.
    await new Promise((resolve) => setTimeout(resolve, 50));
    const doc = await ShortLinkClickModel.findOne({ code: link.code }).exec();
    // Without `dr` this would read duncit.com — our own site — for every click.
    expect(doc?.platform).toBe('Instagram');
    expect(doc?.device_type).toBe('MOBILE');
  });

  it('records a click with no referrer as Direct', async () => {
    const link = await newLink();
    await request(app).get(`/r/${link.code}`).set('user-agent', IPHONE_SAFARI);

    await new Promise((resolve) => setTimeout(resolve, 50));
    const doc = await ShortLinkClickModel.findOne({ code: link.code }).exec();
    expect(doc?.platform).toBe('Direct');
  });

  // Analytics must never cost the visitor their redirect.
  it('still redirects when recording the click blows up', async () => {
    const link = await newLink();
    const record = jest
      .spyOn(shortLinkClickService, 'record')
      .mockRejectedValue(new Error('mongo is down'));

    const res = await request(app).get(`/r/${link.code}`);
    expect(res.status).toBe(302);
    expect(res.headers.location).toContain('utm_source=instagram');

    await new Promise((resolve) => setTimeout(resolve, 50));
    record.mockRestore();
  });
});

describe('the consent banner decides what a click keeps', () => {
  const app = express();
  app.use('/r', buildShortLinkRouter());
  const consentCookie = (marketing: boolean) =>
    `duncit_consent=${encodeURIComponent(
      JSON.stringify({ analytics: false, marketing, decided_at: new Date().toISOString() })
    )}`;
  const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

  it('counts a visitor who never consented without anything that identifies them', async () => {
    const link = await newLink();
    await request(app)
      .get(`/r/${link.code}`)
      .query({ dr: 'https://www.instagram.com/p/1' })
      .set('user-agent', ANDROID_CHROME)
      .set('x-forwarded-for', '103.21.244.0');

    await settle();
    const doc = await ShortLinkClickModel.findOne({ code: link.code }).exec();
    expect(doc?.consent_signal).toBe('NO_CONSENT');
    expect(doc?.ip_hash).toBeNull();
    expect(doc?.user_agent).toBeNull();
    expect(doc?.referrer_url).toBeNull();
    expect(doc?.platform).toBe('Instagram');
  });

  it('keeps the full click for a visitor whose consent cookie allows marketing', async () => {
    const link = await newLink();
    await request(app)
      .get(`/r/${link.code}`)
      .set('cookie', consentCookie(true))
      .set('user-agent', ANDROID_CHROME)
      .set('x-forwarded-for', '103.21.244.0');

    await settle();
    const doc = await ShortLinkClickModel.findOne({ code: link.code }).exec();
    expect(doc?.consent_signal).toBeNull();
    expect(doc?.ip_hash).toBeTruthy();
    expect(doc?.user_agent).toBe(ANDROID_CHROME);
  });

  it('minimises a cookie that refuses marketing, and honours ?c=1 on the landing report', async () => {
    const refused = await newLink();
    await request(app).get(`/r/${refused.code}`).set('cookie', consentCookie(false));
    await settle();
    expect((await ShortLinkClickModel.findOne({ code: refused.code }).exec())?.consent_signal).toBe(
      'NO_CONSENT'
    );

    const landed = await newLink();
    const res = await request(app)
      .get('/r/v')
      .query({ dl: landed.code, c: '1' })
      .set('user-agent', ANDROID_CHROME);
    const doc = await ShortLinkClickModel.findOne({ click_id: res.body.click_id }).exec();
    expect(doc?.consent_signal).toBeNull();
    expect(doc?.user_agent).toBe(ANDROID_CHROME);
  });

  it('lets GPC win over a consent cookie', async () => {
    const link = await newLink();
    await request(app)
      .get(`/r/${link.code}`)
      .set('cookie', consentCookie(true))
      .set('sec-gpc', '1');
    await settle();
    expect((await ShortLinkClickModel.findOne({ code: link.code }).exec())?.consent_signal).toBe(
      'GPC'
    );
  });
});
