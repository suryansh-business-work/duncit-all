/**
 * Booking cutoff (Pod Settings): how many hours before a venue-booked pod
 * starts its minimum of paid guests is counted. 24 by default, 1–168.
 */
import { settingsService } from '../../settings.service';
import { AppSettingsModel } from '../../settings.model';

describe('Booking cutoff hours', () => {
  it('is 24 hours on a fresh install', async () => {
    await expect(settingsService.getPodBookingCutoffHours()).resolves.toBe(24);
    await expect(settingsService.getAppSettings()).resolves.toMatchObject({ pod_booking_cutoff_hours: 24 });
  });

  it('is saved by an admin and read back by the agreement', async () => {
    await expect(settingsService.updateAppSettings({ pod_booking_cutoff_hours: 48 })).resolves.toMatchObject({ pod_booking_cutoff_hours: 48 });
    await expect(settingsService.getPodBookingCutoffHours()).resolves.toBe(48);
  });

  it.each([
    [0, 1],
    [-6, 1],
    [169, 168],
    [1000, 168],
    [12.9, 12],
  ])('holds %p to %p', async (input, saved) => {
    await settingsService.updateAppSettings({ pod_booking_cutoff_hours: input });
    await expect(settingsService.getPodBookingCutoffHours()).resolves.toBe(saved);
  });

  it('falls back to 24 for a value that is not a number', async () => {
    await settingsService.updateAppSettings({ pod_booking_cutoff_hours: 9 });
    await settingsService.updateAppSettings({ pod_booking_cutoff_hours: 'soon' as never });
    await expect(settingsService.getPodBookingCutoffHours()).resolves.toBe(24);
  });

  it('reads a stored value written outside the service through the same range', async () => {
    await AppSettingsModel.collection.updateOne({ singleton_key: 'app' }, { $set: { pod_booking_cutoff_hours: 900 } }, { upsert: true });
    await expect(settingsService.getPodBookingCutoffHours()).resolves.toBe(168);
  });

  it('leaves the other pod settings untouched when saved alone', async () => {
    await settingsService.updateAppSettings({ pod_min_advance_days: 3 });
    await settingsService.updateAppSettings({ pod_booking_cutoff_hours: 6 });
    await expect(settingsService.getAppSettings()).resolves.toMatchObject({ pod_min_advance_days: 3, pod_booking_cutoff_hours: 6 });
  });
});
