/**
 * The per-website Google Analytics tag, against a real database: what the
 * Analytics console sees for every website, what a website is told to load
 * (public), what a save accepts and refuses, who may change it, and whether its
 * insights can be read.
 */
import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { EnvEntryModel } from '@modules/platform/envEntry/envEntry.model';
import { GoogleAnalyticsSiteModel, TRACKED_WEBSITES } from '../../googleAnalytics.model';
import { googleAnalyticsResolvers } from '../../googleAnalytics.resolver';
import { googleAnalyticsService as service } from '../../googleAnalytics.service';

const Q = googleAnalyticsResolvers.Query as Record<string, (...a: any[]) => any>;
const M = googleAnalyticsResolvers.Mutation as Record<string, (...a: any[]) => any>;
const tech = makeContext({ id: new Types.ObjectId().toString(), roles: ['TECH_MANAGER'] });
const outsider = makeContext({ id: new Types.ObjectId().toString(), roles: ['USER'] });

describe('list', () => {
  it('shows every website in order, untagged and off until one is saved', async () => {
    const rows = await service.list();
    expect(rows.map((r) => r.site)).toEqual([...TRACKED_WEBSITES]);
    expect(rows.every((r) => r.measurement_id === null && r.enabled === false && r.updated_at === null)).toBe(true);
  });

  it('shows a saved website’s tag, switch and time next to the untagged ones', async () => {
    await service.save({ site: 'ADS', measurement_id: 'G-ABC123XYZ', enabled: true }, 'u1');
    const rows = await service.list();
    expect(rows.find((r) => r.site === 'ADS')).toMatchObject({ measurement_id: 'G-ABC123XYZ', enabled: true, updated_at: expect.any(String) });
    expect(rows.find((r) => r.site === 'MAIN')).toMatchObject({ measurement_id: null, enabled: false });
  });
});

describe('save', () => {
  it('upper-cases and trims the id, updates in place on the next save and records who did it', async () => {
    await service.save({ site: 'MAIN', measurement_id: '  g-abc123xyz ', enabled: false }, 'u1');
    const second = await service.save({ site: 'MAIN', measurement_id: 'G-NEW456789', enabled: true }, 'u2');
    expect(second).toMatchObject({ site: 'MAIN', measurement_id: 'G-NEW456789', enabled: true });
    expect(await GoogleAnalyticsSiteModel.countDocuments()).toBe(1);
    expect((await GoogleAnalyticsSiteModel.findOne({ site: 'MAIN' }).lean())?.updated_by).toBe('u2');
  });

  it.each(['', 'UA-12345-1', 'G-123', 'G-lower_case!', 'G-TOOLONGTOOLONGTOOLONG'])('refuses %j as a measurement id', async (id) => {
    await expect(service.save({ site: 'MAIN', measurement_id: id, enabled: true }, 'u1')).rejects.toMatchObject({
      extensions: { code: 'BAD_USER_INPUT' }, message: 'Enter a GA4 measurement ID, like G-XXXXXXXXXX.',
    });
    expect(await GoogleAnalyticsSiteModel.countDocuments()).toBe(0);
  });
});

describe('tag', () => {
  it('gives a website its id only while it is switched on', async () => {
    await expect(service.tag('MAIN')).resolves.toBeNull();
    await service.save({ site: 'MAIN', measurement_id: 'G-ABC123XYZ', enabled: false }, 'u1');
    await expect(service.tag('MAIN')).resolves.toBeNull();
    await service.save({ site: 'MAIN', measurement_id: 'G-ABC123XYZ', enabled: true }, 'u1');
    await expect(service.tag('MAIN')).resolves.toBe('G-ABC123XYZ');
    await expect(service.tag('ADS')).resolves.toBeNull();
  });
});

describe('remove', () => {
  it('deletes a website’s tag and says whether there was one', async () => {
    await service.save({ site: 'MAIN', measurement_id: 'G-ABC123XYZ', enabled: true }, 'u1');
    await expect(service.remove('MAIN', 'u1')).resolves.toBe(true);
    await expect(service.remove('MAIN', 'u1')).resolves.toBe(false);
    await expect(service.tag('MAIN')).resolves.toBeNull();
  });
});

describe('connection', () => {
  const saveKey = (service_account_json: string) =>
    EnvEntryModel.create({ name: 'GA', category: 'GOOGLE_ANALYTICS', config: { service_account_json }, is_default: true, is_active: true });

  it('is not configured without a key, and links to where the key goes', async () => {
    await expect(service.connection('PRODUCTION')).resolves.toEqual({
      configured: false,
      client_email: null,
      problem: null,
      setup_url: expect.stringMatching(/^https:\/\/.+\/\?section=GOOGLE_ANALYTICS$/),
    });
  });

  it('names the account to share each property with, and never the key', async () => {
    await saveKey(JSON.stringify({ client_email: 'ga@x.test', private_key: 'the-private-key' }));
    const connection = await service.connection('PRODUCTION');
    expect(connection).toMatchObject({ configured: true, client_email: 'ga@x.test', problem: null });
    expect(JSON.stringify(connection)).not.toContain('the-private-key');
  });

  it('says why a saved key cannot be used', async () => {
    await saveKey('not json');
    await expect(service.connection('PRODUCTION')).resolves.toMatchObject({ configured: false, problem: expect.stringContaining('not valid JSON') });
  });
});

describe('the resolvers', () => {
  it.each(['ANALYTICS_MANAGER', 'TECH_MANAGER', 'SUPER_ADMIN'])('serve %s the tags, their editing and the connection', async (role) => {
    const staff = makeContext({ id: new Types.ObjectId().toString(), roles: [role] });
    await M.saveGoogleAnalyticsSite({}, { input: { site: 'ADS', measurement_id: 'G-ADS1234567', enabled: true } }, staff);
    expect(await Q.googleAnalyticsSites({}, {}, staff)).toHaveLength(TRACKED_WEBSITES.length);
    await expect(Q.googleAnalyticsConnection({}, {}, staff)).resolves.toMatchObject({ configured: false });
    await expect(M.deleteGoogleAnalyticsSite({}, { site: 'ADS' }, staff)).resolves.toBe(true);
  });

  it('serve the tag publicly and everything else to Analytics and Tech staff only', async () => {
    await M.saveGoogleAnalyticsSite({}, { input: { site: 'STATUS', measurement_id: 'G-STAT123456', enabled: true } }, tech);
    await expect(Q.googleAnalyticsTag({}, { site: 'STATUS' })).resolves.toBe('G-STAT123456');
    expect((await Q.googleAnalyticsSites({}, {}, tech)).find((r: { site: string }) => r.site === 'STATUS').measurement_id).toBe('G-STAT123456');
    await expect(M.deleteGoogleAnalyticsSite({}, { site: 'STATUS' }, tech)).resolves.toBe(true);
    expect(() => Q.googleAnalyticsSites({}, {}, outsider)).toThrow();
    expect(() => Q.googleAnalyticsConnection({}, {}, outsider)).toThrow();
    expect(() => Q.googleAnalyticsConnection({}, {}, makeContext(null))).toThrow();
    expect(() => M.saveGoogleAnalyticsSite({}, { input: { site: 'STATUS', measurement_id: 'G-STAT123456', enabled: true } }, outsider)).toThrow();
    expect(() => M.deleteGoogleAnalyticsSite({}, { site: 'STATUS' }, makeContext(null))).toThrow();
  });
});
