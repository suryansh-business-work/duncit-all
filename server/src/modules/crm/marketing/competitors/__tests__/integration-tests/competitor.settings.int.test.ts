import { COMPETITOR_SETTING_DEFAULTS, COMPETITOR_SETTING_LIMITS, CompetitorSettingsModel, loadCompetitorSettings, saveCompetitorSettings } from '../../competitor.settings';
import { DEFAULT_WEIGHTS, DIMENSIONS } from '../../competitor.types';
import { refusal, USER } from '../fixtures';

/** How the section works, kept in one row: a save changes only what it is given, within the limits. */

describe('before anything was saved', () => {
  it('are the defaults, every one within its own limit', async () => {
    expect(await loadCompetitorSettings()).toEqual(COMPETITOR_SETTING_DEFAULTS);
    for (const [key, { min, max }] of Object.entries(COMPETITOR_SETTING_LIMITS).filter(([name]) => name !== 'weight')) {
      const value = COMPETITOR_SETTING_DEFAULTS[key as 'sync_every_hours'];
      expect(value).toBeGreaterThanOrEqual(min);
      expect(value).toBeLessThanOrEqual(max);
    }
  });
});

describe('a save', () => {
  it('changes only what it is given, and remembers who', async () => {
    expect(await saveCompetitorSettings({ sync_every_hours: 48, intel_index: false }, USER)).toEqual({ ...COMPETITOR_SETTING_DEFAULTS, sync_every_hours: 48, intel_index: false });
    expect(await saveCompetitorSettings({ read_whatsapp: false, sync_every_hours: null, posts_per_source: undefined }, USER)).toMatchObject({ sync_every_hours: 48, intel_index: false, read_whatsapp: false, posts_per_source: 25 });
    expect(await CompetitorSettingsModel.find().lean()).toEqual([expect.objectContaining({ key: 'default', updated_by: USER, values: { sync_every_hours: 48, intel_index: false, read_whatsapp: false } })]);
  });

  it('of nothing changes nothing', async () => {
    expect(await saveCompetitorSettings(null, USER)).toEqual(COMPETITOR_SETTING_DEFAULTS);
    expect(await saveCompetitorSettings({ made_up: 4 }, USER)).toEqual(COMPETITOR_SETTING_DEFAULTS);
  });

  it.each(Object.entries(COMPETITOR_SETTING_LIMITS).filter(([key]) => key !== 'weight'))('of %s takes its limits and nothing past them', async (key, { min, max }) => {
    expect(await saveCompetitorSettings({ [key]: min }, USER)).toMatchObject({ [key]: min });
    expect(await saveCompetitorSettings({ [key]: max }, USER)).toMatchObject({ [key]: max });
    for (const value of [min - 1, max + 1, min + 0.5, '30']) {
      const { code, errors } = await refusal(saveCompetitorSettings({ [key]: value }, USER));
      expect(code).toBe('BAD_USER_INPUT');
      expect(errors).toEqual([expect.stringMatching(new RegExp(`^${key}: `))]);
    }
    expect(await loadCompetitorSettings()).toMatchObject({ [key]: max });
  });

  it('refuses a switch that is not on or off', async () => {
    expect((await refusal(saveCompetitorSettings({ sync_enabled: 'yes' }, USER))).code).toBe('BAD_USER_INPUT');
  });
});

describe('the weights', () => {
  const zero = Object.fromEntries(DIMENSIONS.map((key) => [key, 0]));

  it('are saved whole', async () => {
    const weights = { ...zero, REACH: 100, WEB: 1 };
    expect((await saveCompetitorSettings({ weights }, USER)).weights).toEqual(weights);
    expect((await saveCompetitorSettings({ sync_every_hours: 24 }, USER)).weights).toEqual(weights);
  });

  it('are refused when all are zero, one is missing, or one is out of range', async () => {
    expect((await refusal(saveCompetitorSettings({ weights: zero }, USER))).errors).toEqual(['weights: At least one weight must be above 0.']);
    expect((await refusal(saveCompetitorSettings({ weights: { REACH: 50 } }, USER))).code).toBe('BAD_USER_INPUT');
    expect((await refusal(saveCompetitorSettings({ weights: { ...zero, REACH: 101 } }, USER))).code).toBe('BAD_USER_INPUT');
    expect((await refusal(saveCompetitorSettings({ weights: { ...zero, REACH: 1.5 } }, USER))).code).toBe('BAD_USER_INPUT');
    expect((await loadCompetitorSettings()).weights).toEqual(DEFAULT_WEIGHTS);
  });
});

describe('a stored value the limits no longer allow', () => {
  it('is read as its default, and does not break the read', async () => {
    await CompetitorSettingsModel.create({ key: 'default', values: { sync_every_hours: 1 } });
    expect((await loadCompetitorSettings()).sync_every_hours).toBe(24);
  });

  it('falls back alone: every other setting stands', async () => {
    await CompetitorSettingsModel.create({ key: 'default', values: { sync_enabled: false, analysis_enabled: false, intel_index: 'yes', sync_every_hours: 1, posts_per_source: 60, weights: { REACH: 5 } } });
    expect(await loadCompetitorSettings()).toEqual({ ...COMPETITOR_SETTING_DEFAULTS, sync_enabled: false, analysis_enabled: false, posts_per_source: 60 });
  });

  it('is not read at all when the section has no such setting', async () => {
    await CompetitorSettingsModel.create({ key: 'default', values: { made_up: 3, sync_enabled: null } });
    expect(await loadCompetitorSettings()).toEqual(COMPETITOR_SETTING_DEFAULTS);
  });

  it('is not there when the row holds no values', async () => {
    await CompetitorSettingsModel.collection.insertOne({ key: 'default' } as never);
    expect(await loadCompetitorSettings()).toEqual(COMPETITOR_SETTING_DEFAULTS);
  });
});
