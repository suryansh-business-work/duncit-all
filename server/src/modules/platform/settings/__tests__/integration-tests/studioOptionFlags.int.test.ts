/**
 * One studio's option flags, read and switched from that studio's staff
 * console: seeded on, listed in Studio menu order, scoped so a console can
 * switch only its own studio's flags, and refused to anybody outside it.
 */
import type { GraphQLContext } from '@context';
import { GraphQLError } from 'graphql';

import { settingsResolvers } from '../../settings.resolver';
import { settingsService } from '../../settings.service';
import { FeatureFlagModel } from '../../settings.model';
import { isFeatureEnabled } from '../../featureFlag.gate';
import { STUDIO_OPTION_FLAGS_BY_STUDIO } from '../../studioOptionFlags';

const ctxAs = (...roles: string[]) => ({ user: { id: 'staff-1', roles } }) as unknown as GraphQLContext;

const list = (studio: string, ctx: GraphQLContext) => settingsResolvers.Query.studioOptionFlags({}, { studio } as never, ctx);
const set = (studio: string, key: string, enabled: boolean, ctx: GraphQLContext) =>
  settingsResolvers.Mutation.setStudioOptionFlag({}, { studio, key, enabled } as never, ctx);

async function codeOf(run: () => Promise<unknown>): Promise<unknown> {
  try {
    await run();
  } catch (error) {
    expect(error).toBeInstanceOf(GraphQLError);
    return (error as GraphQLError).extensions.code;
  }
  throw new Error('expected a rejection');
}

describe('Studio option flags', () => {
  beforeEach(async () => {
    await FeatureFlagModel.deleteMany({ key: /^studio_/ });
    await settingsService.seedDefaults();
  });

  it('seeds every option of every studio ON, as system flags with a name and description', async () => {
    const keys = Object.values(STUDIO_OPTION_FLAGS_BY_STUDIO).flat().map((seed) => seed.key);
    const rows = await FeatureFlagModel.find({ key: { $in: keys } }).lean();
    expect(rows).toHaveLength(keys.length);
    for (const row of rows) {
      expect(row.enabled).toBe(true);
      expect(row.is_system).toBe(true);
      expect(row.name).toMatch(/^Studio: /);
      expect(row.description).toContain('Partner app, mobile web and the mobile app');
    }
  });

  it('lists a studio\'s flags in Studio menu order to that console\'s staff', async () => {
    const rows = await list('CLUB', ctxAs('ALL_CLUB_ADMINS_ACCESS'));
    expect(rows.map((row) => row.key)).toEqual([
      'studio_club_dashboard',
      'studio_club_clubs',
      'studio_club_monitoring',
      'studio_club_verification',
      'studio_club_auto_pods',
      'studio_club_change_requests',
      'studio_club_withdrawal',
    ]);
    expect(rows[2]).toMatchObject({ name: 'Studio: Club Admin Studio > Pod Monitoring (AI)', enabled: true, is_system: true });
  });

  it('leaves out a flag the seed has not written yet rather than inventing it', async () => {
    await FeatureFlagModel.deleteOne({ key: 'studio_brand_returns' });
    const rows = await list('ECOMM', ctxAs('PRODUCTS_MANAGER'));
    expect(rows.map((row) => row.key)).not.toContain('studio_brand_returns');
    expect(rows).toHaveLength(STUDIO_OPTION_FLAGS_BY_STUDIO.ECOMM.length - 1);
  });

  it('switches an option off and on again, and the public flags follow at once', async () => {
    const ctx = ctxAs('ALL_VENUES_ACCESS');
    const off = await set('VENUE', 'studio_venue_food_menu', false, ctx);
    expect(off).toMatchObject({ key: 'studio_venue_food_menu', enabled: false });
    expect(await isFeatureEnabled('studio_venue_food_menu')).toBe(false);
    const publicFlag = (await settingsService.listPublicFlags()).find((flag) => flag.key === 'studio_venue_food_menu');
    expect(publicFlag).toEqual({ key: 'studio_venue_food_menu', enabled: false, parent_key: 'studio_venue' });

    const on = await set('VENUE', ' STUDIO_VENUE_FOOD_MENU ', true, ctx);
    expect(on.enabled).toBe(true);
    expect(await isFeatureEnabled('studio_venue_food_menu')).toBe(true);
  });

  it('keeps the switch position the console chose when the server seeds again', async () => {
    await set('HOST', 'studio_host_create', false, ctxAs('ALL_HOSTS_ACCESS'));
    await settingsService.seedDefaults();
    expect((await FeatureFlagModel.findOne({ key: 'studio_host_create' }))?.enabled).toBe(false);
  });

  it('refuses a key of another studio, or any other flag, with nothing changed', async () => {
    const ctx = ctxAs('SUPER_ADMIN');
    expect(await codeOf(() => set('HOST', 'studio_venue_food_menu', false, ctx))).toBe('BAD_USER_INPUT');
    expect(await codeOf(() => set('HOST', 'public_signup', false, ctx))).toBe('BAD_USER_INPUT');
    expect((await FeatureFlagModel.findOne({ key: 'studio_venue_food_menu' }))?.enabled).toBe(true);
  });

  it('answers NOT_FOUND for a studio flag whose row is missing on this server', async () => {
    await FeatureFlagModel.deleteOne({ key: 'studio_club_monitoring' });
    expect(await codeOf(() => set('CLUB', 'studio_club_monitoring', false, ctxAs('TECH_MANAGER')))).toBe('NOT_FOUND');
  });

  it('lets each console switch only its own studio, and Tech switch any', async () => {
    expect(await codeOf(() => set('VENUE', 'studio_venue_pods', false, ctxAs('ALL_HOSTS_ACCESS')))).toBe('FORBIDDEN');
    expect(await codeOf(() => list('ECOMM', ctxAs('ALL_VENUES_ACCESS')))).toBe('FORBIDDEN');
    expect(await codeOf(() => list('HOST', ctxAs('HOST')))).toBe('FORBIDDEN');
    expect(await codeOf(() => list('CLUB', ctxAs('CLUB_ADMIN')))).toBe('FORBIDDEN');
    await expect(set('ECOMM', 'studio_brand_orders', false, ctxAs('TECH_MANAGER'))).resolves.toMatchObject({ enabled: false });
    await expect(list('HOST', ctxAs('ONBOARDING_MANAGER'))).resolves.toHaveLength(STUDIO_OPTION_FLAGS_BY_STUDIO.HOST.length);
  });

  it('refuses somebody signed out', async () => {
    const signedOut = { user: null } as unknown as GraphQLContext;
    expect(await codeOf(() => list('VENUE', signedOut))).toMatch(/UNAUTHENTICATED|FORBIDDEN/);
  });
});
