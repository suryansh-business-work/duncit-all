import { useIntroStore } from '@/stores/intro.store';
import { getItem, setItem } from '@/services/secure-storage';
import { logs } from '@duncit/logs';

jest.mock('@/services/secure-storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));

const read = getItem as jest.Mock;
const write = setItem as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
  write.mockResolvedValue(undefined);
  useIntroStore.setState({ seen: null });
});

describe('intro store', () => {
  it('reads a device that has never been past the slider as unseen', async () => {
    read.mockResolvedValue(null);
    await useIntroStore.getState().hydrate();
    expect(read).toHaveBeenCalledWith('duncit.intro.seen');
    expect(useIntroStore.getState().seen).toBe(false);
  });

  it('reads the stored flag as seen', async () => {
    read.mockResolvedValue('1');
    await useIntroStore.getState().hydrate();
    expect(useIntroStore.getState().seen).toBe(true);
  });

  it('keeps a visit marked while the read was still in flight', async () => {
    let answer: (value: string | null) => void = () => undefined;
    read.mockReturnValue(new Promise<string | null>((resolve) => (answer = resolve)));
    const pending = useIntroStore.getState().hydrate();
    useIntroStore.getState().markSeen();
    answer(null);
    await pending;
    expect(useIntroStore.getState().seen).toBe(true);
  });

  it('skips the slider, and says why, when storage cannot be read', async () => {
    const error = new Error('keystore');
    read.mockRejectedValue(error);
    await useIntroStore.getState().hydrate();
    expect(useIntroStore.getState().seen).toBe(true);
    expect(logs.mobileApp.warn).toHaveBeenCalledWith('intro.store', 'hydrate', { error });
  });

  it('writes the flag once, however often it is marked', () => {
    useIntroStore.getState().markSeen();
    useIntroStore.getState().markSeen();
    expect(write).toHaveBeenCalledTimes(1);
    expect(write).toHaveBeenCalledWith('duncit.intro.seen', '1');
  });

  it('logs a write that fails and stays seen for this session', async () => {
    const error = new Error('full');
    write.mockRejectedValue(error);
    useIntroStore.getState().markSeen();
    await Promise.resolve();
    await Promise.resolve();
    expect(useIntroStore.getState().seen).toBe(true);
    expect(logs.mobileApp.warn).toHaveBeenCalledWith('intro.store', 'markSeen', { error });
  });
});
