import { logs } from '@duncit/logs';
import * as SecureStore from 'expo-secure-store';

import { gqlRequest } from '@/services/graphql.client';
import { STORAGE_KEYS } from '@/services/secure-storage';
import { resolveColorMode, resolveCrmTheme, useAppearanceStore } from '../appearance.store';
import { DEFAULT_FEATURES, parseFeatures, useFeaturesStore } from '../features.store';
import { noteTranslationKey, useLocaleStore } from '../locale.store';
import { usePostCallStore } from '../postCall.store';

const mockPhone = { setFeatures: jest.fn(), takePendingPostCall: jest.fn() };
jest.mock('crm-telephony', () => ({
  get CrmTelephony() {
    return mockPhone;
  },
}));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));

const store = (SecureStore as unknown as { __store: Map<string, string> }).__store;
const request = gqlRequest as jest.Mock;

beforeEach(() => {
  store.clear();
  jest.clearAllMocks();
});

describe('features', () => {
  it('reads what was stored and defaults anything missing or broken', () => {
    expect(parseFeatures(null)).toEqual(DEFAULT_FEATURES);
    expect(parseFeatures('{oops')).toEqual(DEFAULT_FEATURES);
    expect(parseFeatures('{"callerId":false,"autoLog":"yes"}')).toEqual({
      callerId: false,
      autoLog: true,
      recordings: true,
    });
  });

  it('pushes the switches to the Android side and stores them', async () => {
    useFeaturesStore.setState({ ...DEFAULT_FEATURES, autoLog: false });
    await useFeaturesStore.getState().set({ callerId: false });
    expect(mockPhone.setFeatures).toHaveBeenLastCalledWith(false, false);
    expect(JSON.parse(store.get(STORAGE_KEYS.features) ?? '{}')).toEqual({
      callerId: false,
      autoLog: false,
      recordings: true,
    });
  });

  it('starts logging from the moment it is switched on', async () => {
    useFeaturesStore.setState({ ...DEFAULT_FEATURES, autoLog: false });
    const before = Date.now();
    await useFeaturesStore.getState().set({ autoLog: true });
    expect(Number(store.get(STORAGE_KEYS.callCheckpoint))).toBeGreaterThanOrEqual(before);
  });

  it('hydrates from storage and tells the Android side', async () => {
    store.set(STORAGE_KEYS.features, '{"callerId":true,"autoLog":false,"recordings":false}');
    await useFeaturesStore.getState().hydrate();
    expect(useFeaturesStore.getState()).toMatchObject({
      hydrated: true,
      autoLog: false,
      recordings: false,
    });
    expect(mockPhone.setFeatures).toHaveBeenCalledWith(true, false);
  });
});

describe('locale', () => {
  it('loads the account language’s catalogue, falling back to the default locale', async () => {
    request
      .mockResolvedValueOnce({
        publicLocales: [
          { code: 'en-IN', is_rtl: false, is_default: true },
          { code: 'hi-IN', is_rtl: false, is_default: false },
        ],
      })
      .mockResolvedValueOnce({ publicTranslations: [{ key: 'crmApp.tabs.home', value: 'होम' }] });
    await useLocaleStore.getState().load('hi-IN');
    expect(useLocaleStore.getState()).toMatchObject({
      locale: 'hi-IN',
      catalogue: { 'crmApp.tabs.home': 'होम' },
    });
    // Only the namespaces the app draws, not every portal's copy.
    expect(request.mock.calls[1][1]).toEqual({
      locale: 'hi-IN',
      namespaces: expect.arrayContaining(['crm', 'crmApp', 'shell']),
    });
  });

  it('fetches a namespace outside its own copy when a key from it is read', async () => {
    useLocaleStore.setState({
      locale: 'en-IN',
      isRtl: false,
      locales: [{ code: 'hi-IN', label: 'Hindi' }],
      catalogue: {},
    });
    request.mockResolvedValueOnce({
      publicTranslations: [{ key: 'crmApp.tabs.home', value: 'होम' }],
    });
    await useLocaleStore.getState().setLocale('hi-IN');

    request.mockResolvedValueOnce({
      publicTranslations: [{ key: 'tech.page.title', value: 'तकनीक' }],
    });
    noteTranslationKey('tech.page.title');
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(request.mock.calls[1][1]).toEqual({ locale: 'hi-IN', namespaces: ['tech'] });
    expect(useLocaleStore.getState().catalogue).toEqual({
      'crmApp.tabs.home': 'होम',
      'tech.page.title': 'तकनीक',
    });
  });

  it('takes the whole catalogue from a server too old to narrow it', async () => {
    useLocaleStore.setState({
      locale: 'en-IN',
      locales: [{ code: 'hi-IN', label: 'Hindi' }],
      catalogue: {},
    });
    request
      .mockRejectedValueOnce(new Error('Unknown argument "namespaces"'))
      .mockResolvedValueOnce({ publicTranslations: [{ key: 'crmApp.tabs.home', value: 'होम' }] });
    await useLocaleStore.getState().setLocale('hi-IN');

    expect(request.mock.calls[1][1]).toEqual({ locale: 'hi-IN' });
    expect(useLocaleStore.getState().catalogue).toEqual({ 'crmApp.tabs.home': 'होम' });
  });

  it('keeps what is loaded and logs it when a later namespace cannot be fetched', async () => {
    const warn = jest.spyOn(logs.crmApp, 'warn').mockImplementation(() => {});
    useLocaleStore.setState({
      locale: 'en-IN',
      locales: [{ code: 'hi-IN', label: 'Hindi' }],
      catalogue: {},
    });
    request.mockResolvedValueOnce({
      publicTranslations: [{ key: 'crmApp.tabs.home', value: 'होम' }],
    });
    await useLocaleStore.getState().setLocale('hi-IN');

    const failure = new Error('offline');
    request.mockRejectedValueOnce(new Error('offline')).mockRejectedValueOnce(failure);
    noteTranslationKey('zzOffline.page.title');
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(warn).toHaveBeenCalledWith('crm-app', 'namespace-load', { error: failure });
    expect(useLocaleStore.getState().catalogue).toEqual({ 'crmApp.tabs.home': 'होम' });
    warn.mockRestore();
  });

  it('does not put late rows into another language', async () => {
    useLocaleStore.setState({
      locale: 'en-IN',
      locales: [{ code: 'hi-IN', label: 'Hindi' }],
      catalogue: {},
    });
    request.mockResolvedValueOnce({ publicTranslations: [] });
    await useLocaleStore.getState().setLocale('hi-IN');

    let answer: (rows: unknown) => void = () => {};
    request.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    noteTranslationKey('zzLate.page.title');
    await new Promise((resolve) => setTimeout(resolve, 0));

    useLocaleStore.setState({ locale: 'en-IN', catalogue: {} });
    answer({ publicTranslations: [{ key: 'zzLate.page.title', value: 'पुराना' }] });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(useLocaleStore.getState().catalogue).toEqual({});
  });

  it('lists the languages, and does not load the one already showing again', async () => {
    useLocaleStore.setState({ locale: 'en-IN', locales: [], catalogue: {} });
    request
      .mockResolvedValueOnce({
        publicLocales: [
          { code: 'en-IN', label: 'English', is_rtl: false, is_default: true },
          { code: 'ur-IN', label: 'اردو', is_rtl: true, is_default: false },
        ],
      })
      .mockResolvedValueOnce({ publicTranslations: [] });
    await useLocaleStore.getState().load(null);
    expect(useLocaleStore.getState().locales.map((l) => l.code)).toEqual(['en-IN', 'ur-IN']);
    await useLocaleStore.getState().load('en-IN');
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('switches to another of the languages at once, with its direction', async () => {
    useLocaleStore.setState({
      locale: 'en-IN',
      isRtl: false,
      catalogue: {},
      locales: [
        { code: 'en-IN', label: 'English', is_rtl: false },
        { code: 'ur-IN', label: 'اردو', is_rtl: true },
        { code: 'hi-IN', label: 'हिन्दी' },
      ],
    });
    request.mockResolvedValueOnce({
      publicTranslations: [{ key: 'crmApp.tabs.home', value: 'ہوم' }],
    });
    await useLocaleStore.getState().setLocale('ur-IN');
    expect(useLocaleStore.getState()).toMatchObject({
      locale: 'ur-IN',
      isRtl: true,
      catalogue: { 'crmApp.tabs.home': 'ہوم' },
    });
    request.mockResolvedValueOnce({ publicTranslations: [] });
    await useLocaleStore.getState().setLocale('hi-IN');
    expect(useLocaleStore.getState()).toMatchObject({ locale: 'hi-IN', isRtl: false });
  });

  it('stays as it is for the same language, one not offered, or a catalogue that cannot be read', async () => {
    useLocaleStore.setState({
      locale: 'en-IN',
      locales: [
        { code: 'en-IN', label: 'English' },
        { code: 'hi-IN', label: 'हिन्दी' },
      ],
    });
    await useLocaleStore.getState().setLocale('en-IN');
    await useLocaleStore.getState().setLocale('fr-FR');
    expect(request).not.toHaveBeenCalled();
    // Neither the narrowed query nor the whole catalogue gets through.
    request.mockRejectedValueOnce(new Error('offline')).mockRejectedValueOnce(new Error('offline'));
    await expect(useLocaleStore.getState().setLocale('hi-IN')).rejects.toThrow('offline');
    expect(useLocaleStore.getState().locale).toBe('en-IN');
  });

  it('keeps the bundled copy when the server cannot be reached', async () => {
    useLocaleStore.setState({ locale: 'en-IN', catalogue: {} });
    request.mockRejectedValueOnce(new Error('offline'));
    await useLocaleStore.getState().load(null);
    expect(useLocaleStore.getState().catalogue).toEqual({});
  });
});

describe('post-call hand-off', () => {
  it('collects what the call receiver left, once', () => {
    mockPhone.takePendingPostCall
      .mockReturnValueOnce({
        number: '9811000001',
        direction: 'OUTBOUND',
        answered: true,
        startedAt: 1,
        endedAt: 2,
      })
      .mockReturnValueOnce(null);
    expect(usePostCallStore.getState().collect()).toBe(true);
    expect(usePostCallStore.getState().pending?.number).toBe('9811000001');
    usePostCallStore.getState().dismiss();
    expect(usePostCallStore.getState().collect()).toBe(false);
  });

  it('says there is no new call while one already shown is still open, so coming back to the app does not reopen it', () => {
    usePostCallStore.setState({
      pending: {
        number: '9811000002',
        direction: 'INBOUND',
        answered: true,
        startedAt: 1,
        endedAt: 2,
      },
    });
    mockPhone.takePendingPostCall.mockReturnValueOnce(null);
    expect(usePostCallStore.getState().collect()).toBe(false);
    expect(usePostCallStore.getState().pending?.number).toBe('9811000002');
  });
});

describe('appearance', () => {
  it('opens dark until a choice is made, then keeps it across launches', async () => {
    expect(resolveColorMode(null, 'light')).toBe('dark');
    expect(resolveColorMode('system', 'light')).toBe('light');
    expect(resolveColorMode('system', null)).toBe('light');
    expect(resolveColorMode('system', 'dark')).toBe('dark');
    useAppearanceStore.getState().toggle('light');
    expect(useAppearanceStore.getState().mode).toBe('dark');
    useAppearanceStore.getState().toggle('dark');
    expect(useAppearanceStore.getState().mode).toBe('light');
    useAppearanceStore.getState().toggle('light');
    expect(resolveColorMode('dark', 'light')).toBe('dark');
    await waitForWrite();
    useAppearanceStore.setState({ mode: null });
    await useAppearanceStore.getState().hydrate();
    expect(useAppearanceStore.getState().mode).toBe('dark');
  });

  it('remembers "follow the phone", and forgetting the choice goes back to the default', async () => {
    useAppearanceStore.getState().choose('system');
    await waitForWrite();
    useAppearanceStore.setState({ mode: null });
    await useAppearanceStore.getState().hydrate();
    expect(useAppearanceStore.getState().mode).toBe('system');
    useAppearanceStore.getState().choose(null);
    await waitForWrite();
    expect(store.has(STORAGE_KEYS.colorMode)).toBe(false);
    await useAppearanceStore.getState().hydrate();
    expect(useAppearanceStore.getState().mode).toBeNull();
  });

  it('keeps the colour theme across launches, and paints Violet for an unknown one', async () => {
    expect(resolveCrmTheme(null)).toBe('violet');
    useAppearanceStore.getState().chooseTheme('teal');
    await waitForWrite();
    useAppearanceStore.setState({ colorTheme: null });
    await useAppearanceStore.getState().hydrate();
    expect(useAppearanceStore.getState().colorTheme).toBe('teal');
    expect(resolveCrmTheme('teal')).toBe('teal');
    expect(resolveCrmTheme('rose')).toBe('violet');
  });

  it('ignores a stored mode it does not know', async () => {
    store.set(STORAGE_KEYS.colorMode, 'sepia');
    await useAppearanceStore.getState().hydrate();
    expect(useAppearanceStore.getState().mode).toBeNull();
  });
});

/** Let the fire-and-forget save land before reading it back. */
const waitForWrite = () => new Promise<void>((resolve) => setImmediate(resolve));
