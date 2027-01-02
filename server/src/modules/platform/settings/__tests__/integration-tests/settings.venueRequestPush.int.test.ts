/**
 * How often an unanswered booking request is reminded on the venue's phone, and
 * when its countdown turns red: 60 minutes each by default.
 */
import { settingsService } from '../../settings.service';
import { AppSettingsModel } from '../../settings.model';

describe('booking request reminder settings', () => {
  it('is an hour for both on a fresh install', async () => {
    await expect(settingsService.getVenueRequestPushSettings()).resolves.toEqual({ reminder_minutes: 60, urgent_minutes: 60 });
    await expect(settingsService.getAppSettings()).resolves.toMatchObject({
      venue_request_reminder_minutes: 60,
      venue_request_urgent_minutes: 60,
    });
  });

  it('is saved by an admin and read back by the reminders', async () => {
    await expect(
      settingsService.updateAppSettings({ venue_request_reminder_minutes: 120, venue_request_urgent_minutes: 30 })
    ).resolves.toMatchObject({ venue_request_reminder_minutes: 120, venue_request_urgent_minutes: 30 });
    await expect(settingsService.getVenueRequestPushSettings()).resolves.toEqual({ reminder_minutes: 120, urgent_minutes: 30 });
  });

  it.each([
    [0, 0],
    [-5, 0],
    [1, 15],
    [90.7, 90],
    [5000, 1440],
    ['soon', 60],
    [null, 60],
  ])('holds a reminder interval of %p to %p', async (input, expected) => {
    await AppSettingsModel.collection.updateOne(
      { singleton_key: 'app' },
      { $set: { venue_request_reminder_minutes: input } },
      { upsert: true }
    );
    await expect(settingsService.getVenueRequestPushSettings()).resolves.toMatchObject({ reminder_minutes: expected });
  });

  it.each([
    [0, 60],
    [-5, 1],
    [45.9, 45],
    [5000, 1440],
    ['soon', 60],
  ])('holds the red threshold %p to %p', async (input, expected) => {
    await AppSettingsModel.collection.updateOne(
      { singleton_key: 'app' },
      { $set: { venue_request_urgent_minutes: input } },
      { upsert: true }
    );
    await expect(settingsService.getVenueRequestPushSettings()).resolves.toMatchObject({ urgent_minutes: expected });
  });
});
