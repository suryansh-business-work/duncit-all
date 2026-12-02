import { DEFAULT_SIMULATOR_SETTINGS, SimulatorSettingsModel } from '../../settings/simulatorSettings.model';
import { simulatorSettingsService } from '../../settings/simulatorSettings.service';
import { clearSimulatorSettings, plainSettings, SETTINGS_KEY, simulatorSettings } from '../../settings/simulatorSettings.store';
import { actor, eventsOf, person, refusal } from '../support/coreFixtures';

/** The settings as the form sends them: everything but the emergency switch. */
const form = () => {
  const { emergency_stop: _stop, ...rest } = plainSettings(null);
  return rest;
};
/** The form with one value, named by its path, set to something else. */
const changed = (path: string, value: unknown) => {
  const input = form() as unknown as Record<string, Record<string, unknown>>;
  const [group, field] = path.split('.');
  if (field) input[group][field] = value;
  else (input as Record<string, unknown>)[group] = value;
  return input;
};

beforeAll(async () => {
  await SimulatorSettingsModel.init();
}, 60_000);
afterEach(() => {
  clearSimulatorSettings();
  jest.restoreAllMocks();
});

describe('the settings', () => {
  it('are the defaults on a new stack, with production open (read-only, behind its own permission)', async () => {
    const settings = await simulatorSettingsService.get();
    expect(settings).toEqual({ ...DEFAULT_SIMULATOR_SETTINGS, updated_by_name: '', updated_at: '' });
    expect(settings.production.enabled).toBe(true);
  });

  it('are saved whole, with who changed them, and written down', async () => {
    const asha = await person('Asha');
    const input = { ...form(), production: { enabled: true }, resource_hosts: ['CDN.example.com', 'cdn.example.com', 'maps.example.com'] };
    const saved = await simulatorSettingsService.update(input, actor({ id: asha }));
    expect(saved).toMatchObject({ production: { enabled: true }, resource_hosts: ['cdn.example.com', 'maps.example.com'], updated_by_name: 'Asha', emergency_stop: false });
    expect(Date.parse(saved.updated_at)).toBeGreaterThan(0);
    expect(await SimulatorSettingsModel.countDocuments()).toBe(1);
    expect(await eventsOf()).toMatchObject([{ category: 'SECURITY', type: 'SETTINGS_CHANGED', actor_id: asha, operation: 'updateSimulatorSettings' }]);
  });

  it('cannot switch the emergency stop off by the way', async () => {
    await simulatorSettingsService.setEmergencyStop(true, actor());
    await simulatorSettingsService.update({ ...form(), emergency_stop: false }, actor());
    expect((await simulatorSettingsService.get()).emergency_stop).toBe(true);
  });

  it('have a switch that stops everything, each way on record', async () => {
    await expect(simulatorSettingsService.setEmergencyStop(true, actor())).resolves.toMatchObject({ emergency_stop: true });
    await expect(simulatorSettingsService.setEmergencyStop(false, actor())).resolves.toMatchObject({ emergency_stop: false });
    expect((await eventsOf()).map((event) => event.type)).toEqual(['EMERGENCY_STOP', 'EMERGENCY_STOP_LIFTED']);
  });
});

describe('the bounds', () => {
  const bounds: [string, number, number][] = [
    ['limits.max_sessions', 1, 8],
    ['limits.max_sessions_per_user', 1, 8],
    ['limits.max_session_minutes', 5, 240],
    ['limits.idle_minutes', 1, 60],
    ['limits.max_recording_minutes', 1, 15],
    ['limits.max_renders_per_user', 1, 20],
    ['recording.raw_retention_days', 1, 365],
    ['retention.activity_days', 7, 365],
    ['retention.security_days', 90, 2555],
    ['automation.max_ai_steps_per_session', 10, 5000],
  ];

  it.each(bounds)('of %s are %i and %i, in whole numbers', async (path, min, max) => {
    const save = (value: unknown) => simulatorSettingsService.update(changed(path, value), actor());
    for (const value of [min, max]) {
      const [group, field] = path.split('.');
      const saved = (await save(value)) as unknown as Record<string, Record<string, unknown>>;
      expect(saved[group][field]).toBe(value);
    }
    for (const value of [min - 1, max + 1, min + 0.5, String(min), null]) {
      await expect(save(value)).rejects.toEqual(refusal('BAD_USER_INPUT'));
    }
  });

  it.each([
    ['recording.default_fps', 25],
    ['recording.privacy_selectors', ['']],
    ['recording.privacy_selectors', Array.from({ length: 41 }, (_, index) => `.s${index}`)],
    ['recording.mask_personal_text', 'yes'],
    ['video.brand_color', 'red'],
    ['video.brand_color', '#F82C2'],
    ['video.intro_title', 'x'.repeat(61)],
    ['production.enabled', 1],
    ['resource_hosts', ['https://cdn.example.com']],
    ['resource_hosts', ['localhost']],
    ['resource_hosts', ['10.0.0.1']],
    ['resource_hosts', Array.from({ length: 61 }, (_, index) => `h${index}.example.com`)],
    ['limits', undefined],
  ])('refuse %s as %j', async (path, value) => {
    await expect(simulatorSettingsService.update(changed(path, value), actor())).rejects.toEqual(refusal('BAD_USER_INPUT'));
    expect(await SimulatorSettingsModel.countDocuments()).toBe(0);
    expect(await eventsOf()).toEqual([]);
  });

  it('allow the three frame rates a capture has', async () => {
    for (const fps of [24, 30, 60]) {
      await expect(simulatorSettingsService.update(changed('recording.default_fps', fps), actor())).resolves.toMatchObject({ recording: { default_fps: fps } });
    }
  });
});

describe('the copy every operation reads', () => {
  it('is held for ten seconds, then read again', async () => {
    const find = jest.spyOn(SimulatorSettingsModel, 'findOne');
    const now = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
    expect(await simulatorSettings()).toEqual(DEFAULT_SIMULATOR_SETTINGS);
    await SimulatorSettingsModel.updateOne({ key: SETTINGS_KEY }, { $set: { production: { enabled: false } } }, { upsert: true });
    now.mockReturnValue(1_009_999);
    expect((await simulatorSettings()).production.enabled).toBe(true);
    expect(find).toHaveBeenCalledTimes(1);
    now.mockReturnValue(1_010_001);
    expect((await simulatorSettings()).production.enabled).toBe(false);
    expect(find).toHaveBeenCalledTimes(2);
  });

  it('is let go the moment somebody changes them', async () => {
    expect((await simulatorSettings()).emergency_stop).toBe(false);
    await simulatorSettingsService.setEmergencyStop(true, actor());
    expect((await simulatorSettings()).emergency_stop).toBe(true);
  });
});
