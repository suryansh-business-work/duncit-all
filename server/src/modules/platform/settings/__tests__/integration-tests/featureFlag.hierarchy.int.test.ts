import { settingsService } from '../../settings.service';
import { settingsResolvers } from '../../settings.resolver';
import { FeatureFlagModel } from '../../settings.model';
import {
  assertFeatureEnabled,
  invalidateFeatureFlagCache,
  isFeatureEnabled,
  PRODUCT_VISIBILITY_FLAG,
} from '../../featureFlag.gate';
import { FLAG_GROUP, GROUP_FLAGS, SUPPORT_FLAG } from '../../featureFlagGroups';
import type { TableQueryInput } from '@utils/table-query';

const GROUP_KEYS = new Set<string>(Object.values(FLAG_GROUP));

const flag = (key: string) => FeatureFlagModel.findOne({ key }).lean();
const setOwn = async (key: string, enabled: boolean) => {
  await FeatureFlagModel.updateOne({ key }, { enabled });
  invalidateFeatureFlagCache();
};

describe('feature flag groups', () => {
  beforeEach(() => invalidateFeatureFlagCache());

  describe('seed', () => {
    beforeEach(() => settingsService.seedDefaults());

    it('seeds every group ON with no parent, and every other system flag inside a group', async () => {
      const system = await FeatureFlagModel.find({ is_system: true }).lean();
      for (const row of system) {
        if (GROUP_KEYS.has(row.key)) {
          expect(row.parent_key ?? null).toBeNull();
        } else {
          expect(GROUP_KEYS.has(row.parent_key ?? '')).toBe(true);
        }
      }
      const groups = await Promise.all(GROUP_FLAGS.map((seed) => flag(seed.key)));
      for (const group of groups) expect(group?.enabled).toBe(true);
      expect((await flag('ask_duncit'))?.parent_key).toBe(FLAG_GROUP.AI);
      expect((await flag(SUPPORT_FLAG.SOS))?.parent_key).toBe(FLAG_GROUP.SUPPORT);
      expect((await flag('studio_club_dashboard'))?.parent_key).toBe(FLAG_GROUP.STUDIO_CLUB);
      expect((await flag(PRODUCT_VISIBILITY_FLAG))?.parent_key ?? null).toBeNull();
    });

    it('puts a system flag back in its group on boot, keeping the switch where the operator left it', async () => {
      await FeatureFlagModel.updateOne({ key: 'leaderboard' }, { parent_key: null, enabled: true });
      await settingsService.seedDefaults();
      const row = await flag('leaderboard');
      expect(row?.parent_key).toBe(FLAG_GROUP.ENGAGEMENT);
      expect(row?.enabled).toBe(true);
    });
  });

  describe('effective state', () => {
    beforeEach(() => settingsService.seedDefaults());

    it('turns a whole group off and restores exactly the children that were on', async () => {
      await setOwn(SUPPORT_FLAG.FAQ, false);
      expect(await isFeatureEnabled(SUPPORT_FLAG.SOS)).toBe(true);

      await setOwn(FLAG_GROUP.SUPPORT, false);
      expect(await isFeatureEnabled(SUPPORT_FLAG.SOS)).toBe(false);
      expect(await isFeatureEnabled(SUPPORT_FLAG.FAQ)).toBe(false);
      // The child's own switch is untouched by the group.
      expect((await flag(SUPPORT_FLAG.SOS))?.enabled).toBe(true);

      await setOwn(FLAG_GROUP.SUPPORT, true);
      expect(await isFeatureEnabled(SUPPORT_FLAG.SOS)).toBe(true);
      expect(await isFeatureEnabled(SUPPORT_FLAG.FAQ)).toBe(false);
    });

    it('seeds the two Onboarding switches, which go off with their group and apart from each other', async () => {
      for (const key of ['strategic_onboarding', 'external_lead_discovery', 'strategic_crm_sync']) {
        expect(await flag(key)).toMatchObject({ is_system: true, enabled: true, parent_key: FLAG_GROUP.ONBOARDING });
      }
      await setOwn('strategic_crm_sync', false);
      expect(await isFeatureEnabled('strategic_onboarding')).toBe(true);
      expect(await isFeatureEnabled('strategic_crm_sync')).toBe(false);

      await setOwn(FLAG_GROUP.ONBOARDING, false);
      expect(await isFeatureEnabled('strategic_onboarding')).toBe(false);
    });

    it('reads a child whose group row is missing as off, and an unknown key as off', async () => {
      await FeatureFlagModel.create({ key: 'orphan_probe', name: 'Orphan', enabled: true, parent_key: 'gone' });
      expect(await isFeatureEnabled('orphan_probe')).toBe(false);
      expect(await isFeatureEnabled('never_created')).toBe(false);
    });

    it('refuses with FEATURE_DISABLED while off, unless the caller bypasses (staff)', async () => {
      await setOwn(FLAG_GROUP.SUPPORT, false);
      await expect(assertFeatureEnabled(SUPPORT_FLAG.SOS)).rejects.toMatchObject({
        extensions: { code: 'FEATURE_DISABLED', flag: SUPPORT_FLAG.SOS },
      });
      await expect(assertFeatureEnabled(SUPPORT_FLAG.SOS, true)).resolves.toBeUndefined();
      await setOwn(FLAG_GROUP.SUPPORT, true);
      await expect(assertFeatureEnabled(SUPPORT_FLAG.SOS)).resolves.toBeUndefined();
    });

    it('sends the apps the effective state with the group key, so old builds obey groups too', async () => {
      await setOwn(FLAG_GROUP.AI, false);
      const pub = await settingsService.listPublicFlags();
      const ask = pub.find((row) => row.key === 'ask_duncit');
      const ai = pub.find((row) => row.key === FLAG_GROUP.AI);
      expect(ask).toEqual({ key: 'ask_duncit', enabled: false, parent_key: FLAG_GROUP.AI });
      expect(ai).toEqual({ key: FLAG_GROUP.AI, enabled: false, parent_key: null });
    });

    it('answers effective_enabled on the Tech table rows', async () => {
      const resolve = settingsResolvers.FeatureFlag.effective_enabled;
      expect(await resolve({ key: SUPPORT_FLAG.LIVE_CHAT })).toBe(true);
      await setOwn(FLAG_GROUP.SUPPORT, false);
      expect(await resolve({ key: SUPPORT_FLAG.LIVE_CHAT })).toBe(false);
      const query: TableQueryInput = {
        filters: [{ field: 'parent_key', op: 'eq', value: FLAG_GROUP.SUPPORT }],
      };
      const page = await settingsService.flagsTable(query);
      expect(page.rows.every((row) => row?.parent_key === FLAG_GROUP.SUPPORT)).toBe(true);
      expect(page.total).toBe(Object.keys(SUPPORT_FLAG).length);
    });
  });

  describe('custom flags', () => {
    beforeEach(async () => {
      await FeatureFlagModel.deleteMany({});
      await settingsService.createFlag({ key: 'grp_a', name: 'Group A', enabled: true });
      await settingsService.createFlag({ key: 'grp_b', name: 'Group B', enabled: true });
    });

    it('creates a flag inside a group, or loose when the group is null, blank or left out', async () => {
      const inside = await settingsService.createFlag({ key: 'Child_One', name: 'Child', parent_key: ' GRP_A ' });
      expect(inside.parent_key).toBe('grp_a');
      expect((await settingsService.createFlag({ key: 'loose_1', name: 'L', parent_key: null })).parent_key).toBeNull();
      expect((await settingsService.createFlag({ key: 'loose_2', name: 'L', parent_key: '' })).parent_key).toBeNull();
      expect((await settingsService.createFlag({ key: 'loose_3', name: 'L' })).parent_key).toBeNull();
    });

    it('refuses an unknown group, itself, a group inside a group, and a group moving into another', async () => {
      await settingsService.createFlag({ key: 'child_a', name: 'C', parent_key: 'grp_a' });
      const code = { extensions: { code: 'BAD_USER_INPUT', field: 'parent_key' } };
      await expect(settingsService.createFlag({ key: 'x1', name: 'X', parent_key: 'nope' })).rejects.toMatchObject(code);
      await expect(settingsService.createFlag({ key: 'x2', name: 'X', parent_key: 'x2' })).rejects.toThrow(/its own group/);
      await expect(settingsService.createFlag({ key: 'x3', name: 'X', parent_key: 'child_a' })).rejects.toThrow(
        /sits inside another group/,
      );
      const groupA = await flag('grp_a');
      await expect(settingsService.updateFlag(String(groupA?._id), { parent_key: 'grp_b' })).rejects.toThrow(
        /group with flags inside it/,
      );
      expect(await FeatureFlagModel.countDocuments({ key: /^x/ })).toBe(0);
    });

    it('moves a custom flag between groups and out of them; leaving parent_key out keeps it', async () => {
      const child = await settingsService.createFlag({ key: 'mover', name: 'M', parent_key: 'grp_a' });
      expect((await settingsService.updateFlag(child.id, { parent_key: 'grp_b' })).parent_key).toBe('grp_b');
      expect((await settingsService.updateFlag(child.id, { name: 'Renamed' })).parent_key).toBe('grp_b');
      expect((await settingsService.updateFlag(child.id, { parent_key: null })).parent_key).toBeNull();
    });

    it('refuses to delete a group that still has flags, then deletes it once empty', async () => {
      const child = await settingsService.createFlag({ key: 'kid', name: 'K', parent_key: 'grp_a' });
      const group = await flag('grp_a');
      await expect(settingsService.deleteFlag(String(group?._id))).rejects.toMatchObject({
        extensions: { code: 'FAILED_PRECONDITION' },
      });
      await settingsService.deleteFlag(child.id);
      await expect(settingsService.deleteFlag(String(group?._id))).resolves.toBe(true);
    });

    it('answers NOT_FOUND for an update of a flag that does not exist', async () => {
      await expect(
        settingsService.updateFlag('64b0000000000000000000aa', { parent_key: 'grp_a' }),
      ).rejects.toThrow(/not found/i);
    });
  });

  describe('system flags', () => {
    beforeEach(() => settingsService.seedDefaults());

    it("refuses moving a system flag to another group, but accepts saving its own group again", async () => {
      const row = await flag('gift_cards');
      const id = String(row?._id);
      await expect(settingsService.updateFlag(id, { parent_key: FLAG_GROUP.AI })).rejects.toThrow(
        /group is fixed/,
      );
      const same = await settingsService.updateFlag(id, { parent_key: FLAG_GROUP.PAYMENTS, name: 'Gift Cards' });
      expect(same.parent_key).toBe(FLAG_GROUP.PAYMENTS);
    });

    it('imports a file that keeps system flags in their platform group and files custom ones as asked', async () => {
      const result = await settingsService.importFlags([
        { key: 'gift_cards', name: 'Gift Cards', enabled: true, parent_key: FLAG_GROUP.AI },
        { key: 'imported_child', name: 'Imported', enabled: true, parent_key: FLAG_GROUP.SUPPORT },
        { key: 'imported_loose', name: 'Loose', enabled: false },
      ]);
      expect(result).toEqual({
        created: ['imported_child', 'imported_loose'],
        updated: ['gift_cards'],
        skipped: [],
      });
      expect((await flag('gift_cards'))?.parent_key).toBe(FLAG_GROUP.PAYMENTS);
      expect((await flag('imported_child'))?.parent_key).toBe(FLAG_GROUP.SUPPORT);
      expect((await flag('imported_loose'))?.parent_key ?? null).toBeNull();

      // A file taken before groups says nothing about them: the flag keeps its group.
      await settingsService.importFlags([{ key: 'imported_child', name: 'Imported', enabled: false }]);
      const kept = await flag('imported_child');
      expect(kept?.parent_key).toBe(FLAG_GROUP.SUPPORT);
      expect(kept?.enabled).toBe(false);
      // …and one that names no group (null) takes it out.
      await settingsService.importFlags([{ key: 'imported_child', name: 'Imported', parent_key: null }]);
      expect((await flag('imported_child'))?.parent_key ?? null).toBeNull();
    });
  });
});
