import * as SecureStore from 'expo-secure-store';
import { ambientDateSettings, formatDateTime, resetAmbientDateSettings } from '@duncit/datetime';

import { gqlRequest } from '@/services/graphql.client';
import { STORAGE_KEYS } from '@/services/secure-storage';
import { loadDateSettings } from '../date-settings';

jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));

const store = (SecureStore as unknown as { __store: Map<string, string> }).__store;
const request = gqlRequest as jest.Mock;
const server = { date_format: 'yyyy-MM-dd', time_format: 'HH:mm', time_zone: 'Asia/Kolkata' };

beforeEach(() => {
  store.clear();
  jest.clearAllMocks();
  resetAmbientDateSettings();
});

describe('loadDateSettings', () => {
  it('writes dates in the admin pattern and zone, and keeps the settings for the next launch', async () => {
    request.mockResolvedValue({ publicAppSettings: server });
    await loadDateSettings();
    expect(formatDateTime('2026-12-01T10:00:00.000Z')).toBe('2026-12-01 · 15:30');
    expect(JSON.parse(store.get(STORAGE_KEYS.dateSettings) ?? '{}')).toEqual(server);
    expect(request).toHaveBeenCalledWith(expect.anything(), undefined, { auth: false });
  });

  it('keeps the saved settings when the server cannot be reached', async () => {
    store.set(STORAGE_KEYS.dateSettings, JSON.stringify(server));
    request.mockRejectedValue(new Error('offline'));
    await loadDateSettings();
    expect(ambientDateSettings()).toMatchObject({
      dateFormat: 'yyyy-MM-dd',
      timeFormat: 'HH:mm',
      timeZoneAware: true,
    });
  });

  it('falls back to the platform defaults, zone-aware, when nothing readable is saved', async () => {
    store.set(STORAGE_KEYS.dateSettings, '{oops');
    request.mockRejectedValue(new Error('offline'));
    await loadDateSettings();
    expect(ambientDateSettings().timeZoneAware).toBe(true);
    expect(ambientDateSettings().dateFormat).not.toBe('');
  });
});
