import * as SecureStore from 'expo-secure-store';

import { getColorThemePref, getThemePref, setColorThemePref, setThemePref } from '@/services/theme';

jest.mock('expo-secure-store');
const mockedGet = jest.mocked(SecureStore.getItemAsync);
const mockedSet = jest.mocked(SecureStore.setItemAsync);

afterEach(() => jest.clearAllMocks());

describe('theme preference store', () => {
  it('reads each valid persisted mode, System included', async () => {
    for (const mode of ['light', 'dark', 'system']) {
      mockedGet.mockResolvedValueOnce(mode);
      expect(await getThemePref()).toBe(mode);
    }
  });

  it('returns null for a missing or invalid mode', async () => {
    mockedGet.mockResolvedValue(null);
    expect(await getThemePref()).toBeNull();
    mockedGet.mockResolvedValue('purple');
    expect(await getThemePref()).toBeNull();
  });

  it('persists a mode under its key', async () => {
    mockedSet.mockResolvedValue();
    await setThemePref('system');
    expect(mockedSet).toHaveBeenCalledWith('duncit.theme', 'system');
  });

  it('reads and persists the colour theme under its own key', async () => {
    mockedGet.mockResolvedValue('ocean');
    expect(await getColorThemePref()).toBe('ocean');
    expect(mockedGet).toHaveBeenCalledWith('duncit.color_theme');
    mockedSet.mockResolvedValue();
    await setColorThemePref('teal');
    expect(mockedSet).toHaveBeenCalledWith('duncit.color_theme', 'teal');
  });
});
