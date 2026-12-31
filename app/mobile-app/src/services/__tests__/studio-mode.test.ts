import { getLastStudio, getStudioMode, setStudioMode } from '@/services/studio-mode';
import { getItem, setItem } from '@/services/secure-storage';

jest.mock('@/services/secure-storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));
const mockGet = getItem as jest.Mock;
const mockSet = setItem as jest.Mock;

beforeEach(() => jest.clearAllMocks());

describe('studio-mode service', () => {
  it('returns a valid persisted mode', async () => {
    mockGet.mockResolvedValueOnce('HOST');
    expect(await getStudioMode()).toBe('HOST');
  });

  it('returns null for missing or invalid values', async () => {
    mockGet.mockResolvedValueOnce(null);
    expect(await getStudioMode()).toBeNull();
    mockGet.mockResolvedValueOnce('NONSENSE');
    expect(await getStudioMode()).toBeNull();
  });

  it('persists a mode', async () => {
    mockSet.mockResolvedValueOnce(undefined);
    await setStudioMode('VENUE');
    expect(mockSet).toHaveBeenCalledWith('duncit.studio_mode', 'VENUE');
  });

  it('keeps the last studio when the user goes back to User mode', async () => {
    await setStudioMode('CLUB');
    expect(mockSet).toHaveBeenCalledWith('duncit.studio_last', 'CLUB');
    mockSet.mockClear();
    await setStudioMode('USER');
    expect(mockSet.mock.calls).toEqual([['duncit.studio_mode', 'USER']]);
  });

  it('reads the last studio, never User or an unknown value', async () => {
    mockGet.mockResolvedValueOnce('CLUB');
    expect(await getLastStudio()).toBe('CLUB');
    mockGet.mockResolvedValueOnce('USER');
    expect(await getLastStudio()).toBeNull();
    mockGet.mockResolvedValueOnce('NONSENSE');
    expect(await getLastStudio()).toBeNull();
  });
});
