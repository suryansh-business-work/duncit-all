/**
 * Social Calendar settings against a real database: the defaults, a save of one
 * part that leaves the rest, how each part is cleaned, and what is refused.
 */
import {
  CALENDAR_LIMITS,
  CALENDAR_SETTINGS_DEFAULTS,
  QUALITY_PARAMETER_LIBRARY,
  SocialCalendarSettingsModel,
  checkedLabels,
  loadCalendarSettings,
  saveCalendarSettings,
} from '../../social.calendar.settings';

const USER = 'u1';
const refused = (message: string) => ({ message, extensions: { code: 'BAD_USER_INPUT' } });

describe('reading', () => {
  it('starts from the defaults, with parameters ready to judge by', async () => {
    const settings = await loadCalendarSettings();
    expect(settings).toEqual(CALENDAR_SETTINGS_DEFAULTS);
    expect(settings.quality_parameters).toHaveLength(8);
    expect(QUALITY_PARAMETER_LIBRARY).toEqual(expect.arrayContaining(settings.quality_parameters));
    expect(new Set(QUALITY_PARAMETER_LIBRARY).size).toBe(QUALITY_PARAMETER_LIBRARY.length);
    for (const parameter of QUALITY_PARAMETER_LIBRARY) expect(parameter.length).toBeLessThanOrEqual(CALENDAR_LIMITS.parameterLength);
  });

  it('hands out copies, so a caller cannot change the defaults', async () => {
    (await loadCalendarSettings()).labels.push('Mine');
    expect((await loadCalendarSettings()).labels).not.toContain('Mine');
  });
});

describe('saving', () => {
  it('changes only the part it is given, and a part sent as null is left as it is', async () => {
    await saveCalendarSettings({ quality_parameters: ['Our own rule'], labels: null }, USER);
    const saved = await saveCalendarSettings({ quality_min_score: 85, quality_auto_check: true }, USER);
    expect(saved).toMatchObject({ quality_parameters: ['Our own rule'], quality_min_score: 85, quality_auto_check: true, labels: CALENDAR_SETTINGS_DEFAULTS.labels });
    expect(await SocialCalendarSettingsModel.countDocuments()).toBe(1);
    expect((await SocialCalendarSettingsModel.findOne().lean())?.updated_by).toBe(USER);
  });

  it('lets a team keep no label at all', async () => {
    expect((await saveCalendarSettings({ labels: [] }, USER)).labels).toEqual([]);
    expect((await loadCalendarSettings()).labels).toEqual([]);
  });

  it('trims texts and keeps each once, whatever its capitals', async () => {
    const saved = await saveCalendarSettings({ quality_parameters: [' Clear ', 'clear', 'Kind'], labels: ['Event', 'EVENT'] }, USER);
    expect(saved.quality_parameters).toEqual(['Clear', 'Kind']);
    expect(saved.labels).toEqual(['Event']);
  });

  it('takes hashtags with or without their sign, once each', async () => {
    const saved = await saveCalendarSettings({ hashtag_groups: [{ name: ' Pune ', hashtags: ['#PuneLife', 'pune life', 'Run Club'] }] }, USER);
    expect(saved.hashtag_groups).toEqual([{ name: 'Pune', hashtags: ['PuneLife', 'RunClub'] }]);
  });

  it('keeps posting times through the week, each once, for every network when none is named', async () => {
    const saved = await saveCalendarSettings(
      {
        posting_times: [
          { weekday: 5, time: '18:00', platform: 'INSTAGRAM' },
          { weekday: 1, time: '09:30' },
          { weekday: 1, time: '09:30', platform: null },
        ],
      },
      USER
    );
    expect(saved.posting_times).toEqual([
      { weekday: 1, time: '09:30', platform: null },
      { weekday: 5, time: '18:00', platform: 'INSTAGRAM' },
    ]);
  });

  it('keeps one goal per network', async () => {
    expect((await saveCalendarSettings({ weekly_goals: [{ platform: 'X', posts: 5 }] }, USER)).weekly_goals).toEqual([{ platform: 'X', posts: 5 }]);
  });

  it.each([
    [{ quality_parameters: [] }, 'quality_parameters: keep at least one parameter'],
    [{ quality_parameters: ['  '] }, /quality_parameters\.0: /],
    [{ quality_parameters: Array.from({ length: 21 }, (_, i) => `Rule ${i}`) }, /quality_parameters: /],
    [{ quality_parameters: ['x'.repeat(161)] }, /quality_parameters\.0: /],
    [{ quality_min_score: 101 }, /quality_min_score: /],
    [{ quality_min_score: 70.5 }, /quality_min_score: /],
    [{ labels: ['x'.repeat(41)] }, /labels\.0: /],
    [{ hashtag_groups: [{ name: 'A', hashtags: ['#'] }] }, /hashtag_groups\.0\.hashtags\.0: /],
    [{ hashtag_groups: [{ name: 'A', hashtags: [] }] }, /hashtag_groups\.0\.hashtags: /],
    [{ hashtag_groups: [{ name: 'A', hashtags: ['x'] }, { name: 'a', hashtags: ['y'] }] }, 'hashtag_groups: give every group its own name'],
    [{ posting_times: [{ weekday: 1, time: '24:00' }] }, 'posting_times.0.time: use HH:mm'],
    [{ posting_times: [{ weekday: 8, time: '10:00' }] }, /posting_times\.0\.weekday: /],
    [{ weekly_goals: [{ platform: 'X', posts: 0 }] }, /weekly_goals\.0\.posts: /],
    [{ weekly_goals: [{ platform: 'X', posts: 1 }, { platform: 'X', posts: 2 }] }, 'weekly_goals: set one goal per network'],
    [{ something_else: true }, /settings: /],
  ])('refuses %j', async (input, message) => {
    await expect(saveCalendarSettings(input, USER)).rejects.toMatchObject({
      message: typeof message === 'string' ? message : expect.stringMatching(message),
      extensions: { code: 'BAD_USER_INPUT' },
    });
    expect(await SocialCalendarSettingsModel.countDocuments()).toBe(0);
  });
});

describe("a post's labels", () => {
  it('are trimmed, kept once each and never blank', () => {
    expect(checkedLabels([' Event ', 'event', '', 'Tips'])).toEqual(['Event', 'Tips']);
    expect(checkedLabels(null)).toEqual([]);
  });

  it('are refused past their limits', () => {
    expect(() => checkedLabels(['x'.repeat(41)])).toThrow('Keep a label within 40 characters.');
    expect(() => checkedLabels(Array.from({ length: 11 }, (_, i) => `Label ${i}`))).toThrow('Put at most 10 labels on one post.');
  });

  it('answer with a message a form can show', () => {
    let thrown: unknown;
    try {
      checkedLabels(['x'.repeat(41)]);
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toMatchObject(refused('Keep a label within 40 characters.'));
  });
});
