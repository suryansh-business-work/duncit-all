/**
 * The warm-up settings record against a real database: created with the
 * defaults on first read, every rule the console's form applies checked again
 * on the server, and a regenerated tag.
 */
import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { DEFAULT_SETTINGS } from '../../warmup.constants';
import { WarmupSettingsModel } from '../../warmup.model';
import { getSettings, newTag, regenerateTag, updateSettings, validateSettings, type SettingsInput } from '../../warmup.settings';

const ACTOR = new Types.ObjectId().toHexString();
const TAG_SHAPE = /^[A-HJ-NP-Z2-9]{6}$/;

const valid = (over: Partial<SettingsInput> = {}): SettingsInput => ({
  start_per_day: 3,
  ramp_per_day: 2,
  max_per_day: 50,
  reply_rate: 40,
  weekdays_only: true,
  window_start: '08:30',
  window_end: '18:45',
  timezone: 'Europe/London',
  label_name: '  Pool Mail  ',
  languages: ['en', 'hi'],
  pause_failure_rate: 5,
  ...over,
});

/** The field a refused input names, or null when it was accepted. */
function refusedField(input: SettingsInput): string | null {
  try {
    validateSettings(input);
    return null;
  } catch (error) {
    expect(error).toBeInstanceOf(GraphQLError);
    expect((error as GraphQLError).extensions.code).toBe('BAD_USER_INPUT');
    return (error as GraphQLError).extensions.field as string;
  }
}

describe('newTag', () => {
  it('is six letters and digits without look-alikes (no I, O, 0 or 1)', () => {
    for (let i = 0; i < 50; i += 1) expect(newTag()).toMatch(TAG_SHAPE);
  });
});

describe('getSettings', () => {
  it('creates the record with the defaults and a tag on first read, and returns the same one after', async () => {
    const first = await getSettings();
    expect(first).toMatchObject({ key: 'default', ...DEFAULT_SETTINGS, languages: ['en', 'hinglish'] });
    expect(first.tag).toMatch(TAG_SHAPE);
    const again = await getSettings();
    expect(String(again._id)).toBe(String(first._id));
    expect(again.tag).toBe(first.tag);
    expect(await WarmupSettingsModel.countDocuments()).toBe(1);
  });
});

describe('validateSettings', () => {
  it('accepts a complete, sensible input', () => {
    expect(refusedField(valid())).toBeNull();
  });

  it('refuses a starting number that is not whole, below 1 or above 100', () => {
    expect(refusedField(valid({ start_per_day: 1.5 }))).toBe('start_per_day');
    expect(refusedField(valid({ start_per_day: 0 }))).toBe('start_per_day');
    expect(refusedField(valid({ start_per_day: 101, max_per_day: 101 }))).toBe('start_per_day');
  });

  it('refuses a ramp above 10 a day', () => {
    expect(refusedField(valid({ ramp_per_day: 11 }))).toBe('ramp_per_day');
    expect(refusedField(valid({ ramp_per_day: 0 }))).toBeNull();
  });

  it('refuses a daily maximum below the starting number or above 100', () => {
    expect(refusedField(valid({ start_per_day: 10, max_per_day: 9 }))).toBe('max_per_day');
    expect(refusedField(valid({ max_per_day: 101 }))).toBe('max_per_day');
    expect(refusedField(valid({ start_per_day: 10, max_per_day: 10 }))).toBeNull();
  });

  it('refuses a reply rate outside 0 to 100 and a pause rate outside 1 to 50', () => {
    expect(refusedField(valid({ reply_rate: 101 }))).toBe('reply_rate');
    expect(refusedField(valid({ reply_rate: 0 }))).toBeNull();
    expect(refusedField(valid({ pause_failure_rate: 0 }))).toBe('pause_failure_rate');
    expect(refusedField(valid({ pause_failure_rate: 51 }))).toBe('pause_failure_rate');
  });

  it('refuses times that are not HH:MM and a window that does not end after it starts', () => {
    expect(refusedField(valid({ window_start: '9:00' }))).toBe('window_start');
    expect(refusedField(valid({ window_end: '24:00' }))).toBe('window_end');
    expect(refusedField(valid({ window_start: '10:00', window_end: '10:00' }))).toBe('window_end');
    expect(refusedField(valid({ window_start: '10:00', window_end: '09:59' }))).toBe('window_end');
  });

  it('refuses a time zone the runtime does not know', () => {
    expect(refusedField(valid({ timezone: 'Mars/Olympus_Mons' }))).toBe('timezone');
  });

  it('refuses a Gmail label shorter than 2 or longer than 40 characters once trimmed', () => {
    expect(refusedField(valid({ label_name: '  W  ' }))).toBe('label_name');
    expect(refusedField(valid({ label_name: 'x'.repeat(41) }))).toBe('label_name');
    expect(refusedField(valid({ label_name: 'x'.repeat(40) }))).toBeNull();
  });

  it('refuses no language and a language the composer does not write', () => {
    expect(refusedField(valid({ languages: [] }))).toBe('languages');
    expect(refusedField(valid({ languages: ['en', 'fr'] }))).toBe('languages');
  });
});

describe('updateSettings', () => {
  it('saves every field, trims the label and records who changed it, keeping the tag', async () => {
    const before = await getSettings();
    const saved = await updateSettings(valid(), ACTOR);
    expect(saved).toMatchObject({
      start_per_day: 3,
      ramp_per_day: 2,
      max_per_day: 50,
      reply_rate: 40,
      weekdays_only: true,
      window_start: '08:30',
      window_end: '18:45',
      timezone: 'Europe/London',
      label_name: 'Pool Mail',
      languages: ['en', 'hi'],
      pause_failure_rate: 5,
      tag: before.tag,
    });
    expect(String(saved.updated_by)).toBe(ACTOR);
  });

  it('creates the record first when nothing was read yet', async () => {
    const saved = await updateSettings(valid({ max_per_day: 20 }), ACTOR);
    expect(saved.max_per_day).toBe(20);
    expect(saved.tag).toMatch(TAG_SHAPE);
    expect(await WarmupSettingsModel.countDocuments()).toBe(1);
  });

  it('saves nothing when a rule is broken', async () => {
    await getSettings();
    await expect(updateSettings(valid({ reply_rate: -1 }), ACTOR)).rejects.toThrow('The reply rate is a percentage, 0 to 100.');
    expect((await getSettings()).reply_rate).toBe(DEFAULT_SETTINGS.reply_rate);
  });
});

describe('regenerateTag', () => {
  it('gives the record a new tag and records who asked', async () => {
    const before = await getSettings();
    const after = await regenerateTag(ACTOR);
    expect(after.tag).toMatch(TAG_SHAPE);
    expect(after.tag).not.toBe(before.tag);
    expect(String(after.updated_by)).toBe(ACTOR);
    expect((await getSettings()).tag).toBe(after.tag);
  });
});
