import { useStudioModeStore } from '@/stores/studio-mode.store';
import { getLastStudio, getStudioMode, setStudioMode } from '@/services/studio-mode';

jest.mock('@/services/studio-mode', () => ({
  getLastStudio: jest.fn(async () => null),
  getStudioMode: jest.fn(),
  setStudioMode: jest.fn(),
}));
const mockGet = getStudioMode as jest.Mock;
const mockSet = setStudioMode as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  useStudioModeStore.setState({ mode: 'USER', lastStudio: null, hydrated: false });
});

describe('studio-mode store', () => {
  it('hydrates a persisted mode', async () => {
    mockGet.mockResolvedValueOnce('HOST');
    await useStudioModeStore.getState().hydrate();
    expect(useStudioModeStore.getState().mode).toBe('HOST');
    expect(useStudioModeStore.getState().hydrated).toBe(true);
  });

  it('remembers the last studio across a return to User mode', async () => {
    mockGet.mockResolvedValueOnce('USER');
    (getLastStudio as jest.Mock).mockResolvedValueOnce('CLUB');
    await useStudioModeStore.getState().hydrate();
    expect(useStudioModeStore.getState()).toMatchObject({ mode: 'USER', lastStudio: 'CLUB' });
    mockSet.mockResolvedValue(undefined);
    useStudioModeStore.getState().setMode('VENUE');
    useStudioModeStore.getState().setMode('USER');
    expect(useStudioModeStore.getState()).toMatchObject({ mode: 'USER', lastStudio: 'VENUE' });
  });

  it('defaults to USER when nothing is persisted', async () => {
    mockGet.mockResolvedValueOnce(null);
    await useStudioModeStore.getState().hydrate();
    expect(useStudioModeStore.getState().mode).toBe('USER');
  });

  it('sets and persists the mode', () => {
    mockSet.mockResolvedValueOnce(undefined);
    useStudioModeStore.getState().setMode('VENUE');
    expect(useStudioModeStore.getState().mode).toBe('VENUE');
    expect(mockSet).toHaveBeenCalledWith('VENUE');
  });

  it('keeps the new mode even if persistence fails', async () => {
    mockSet.mockRejectedValueOnce(new Error('nope'));
    useStudioModeStore.getState().setMode('HOST');
    await Promise.resolve();
    expect(useStudioModeStore.getState().mode).toBe('HOST');
  });
});
