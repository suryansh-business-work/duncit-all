import { logs } from '@duncit/logs';

import { graphqlRequest } from '@/services/graphql.client';
import { getItem, setItem } from '@/services/secure-storage';
import { noteTranslationKey, useLocaleStore } from '@/stores/locale.store';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/services/secure-storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));

const mockRequest = graphqlRequest as jest.Mock;
const mockGet = getItem as jest.Mock;
const mockSet = setItem as jest.Mock;

const LOCALES = [
  { code: 'en-IN', label: 'English', is_default: true },
  { code: 'hi-IN', label: 'हिन्दी', is_rtl: false },
  { code: 'ar-AE', label: 'العربية', is_rtl: true },
];

/** graphqlRequest is called for locales first, then the catalogue. */
const mockFetches = (locales = LOCALES, entries = [{ key: 'a.b', value: 'A' }]) =>
  mockRequest
    .mockResolvedValueOnce({ publicLocales: locales })
    .mockResolvedValueOnce({ publicTranslations: entries });

beforeEach(() => {
  mockRequest.mockReset();
  mockGet.mockReset().mockResolvedValue(null);
  mockSet.mockReset().mockResolvedValue(undefined);
  useLocaleStore.setState({
    locales: [],
    catalogue: {},
    locale: 'en-IN',
    isRtl: false,
    hydrated: false,
  });
});

describe('useLocaleStore.hydrate', () => {
  it('loads locales + catalogue and honours the signed-in user language', async () => {
    mockFetches();
    await useLocaleStore.getState().hydrate('hi-IN');
    const state = useLocaleStore.getState();
    expect(state.locale).toBe('hi-IN');
    expect(state.hydrated).toBe(true);
    expect(state.catalogue).toEqual({ 'a.b': 'A' });
  });

  it('falls back to the device choice, then the platform default', async () => {
    mockGet.mockResolvedValue('ar-AE');
    mockFetches();
    await useLocaleStore.getState().hydrate(null);
    expect(useLocaleStore.getState().locale).toBe('ar-AE');
    // RTL flows straight from the resolved locale.
    expect(useLocaleStore.getState().isRtl).toBe(true);

    useLocaleStore.setState({ hydrated: false });
    mockGet.mockResolvedValue(null);
    mockRequest.mockReset();
    mockFetches();
    await useLocaleStore.getState().hydrate(null);
    expect(useLocaleStore.getState().locale).toBe('en-IN');
  });

  it('still hydrates when storage or the API is unavailable', async () => {
    mockGet.mockRejectedValue(new Error('no storage'));
    mockRequest.mockRejectedValue(new Error('offline'));
    await useLocaleStore.getState().hydrate();
    const state = useLocaleStore.getState();
    // The bundled fallback is what renders — never a crash or blank UI.
    expect(state.hydrated).toBe(true);
    expect(state.locales).toEqual([]);
    expect(state.catalogue).toEqual({});
    expect(state.locale).toBe('en-IN');
  });

  it('survives a SUCCESSFUL response that omits publicLocales', async () => {
    // An older server or a partial response never reaches the catch above, so
    // this used to crash the first screen that translated anything.
    mockRequest.mockResolvedValueOnce({});
    await useLocaleStore.getState().hydrate();
    const state = useLocaleStore.getState();
    expect(state.hydrated).toBe(true);
    expect(state.locales).toEqual([]);
    expect(state.locale).toBe('en-IN');
  });

  it('clears the catalogue when it cannot be fetched', async () => {
    mockRequest
      .mockResolvedValueOnce({ publicLocales: LOCALES })
      .mockRejectedValueOnce(new Error('offline'));
    await useLocaleStore.getState().hydrate('hi-IN');
    expect(useLocaleStore.getState().catalogue).toEqual({});
  });
});

describe('useLocaleStore.setLocale', () => {
  it('switches, persists and reloads the catalogue', async () => {
    mockFetches();
    await useLocaleStore.getState().hydrate('en-IN');

    mockRequest.mockResolvedValueOnce({ publicTranslations: [{ key: 'a.b', value: 'अ' }] });
    await useLocaleStore.getState().setLocale('hi-IN');

    expect(useLocaleStore.getState().locale).toBe('hi-IN');
    expect(useLocaleStore.getState().catalogue).toEqual({ 'a.b': 'अ' });
    expect(mockSet).toHaveBeenCalledWith('duncit_locale', 'hi-IN');
  });

  it('keeps the choice in memory when it cannot be persisted', async () => {
    mockFetches();
    await useLocaleStore.getState().hydrate('en-IN');
    mockSet.mockRejectedValue(new Error('no storage'));
    mockRequest.mockResolvedValueOnce({ publicTranslations: [] });
    await useLocaleStore.getState().setLocale('hi-IN');
    expect(useLocaleStore.getState().locale).toBe('hi-IN');
  });

  it('uses the requested code when the platform has no locales loaded', async () => {
    mockRequest.mockResolvedValueOnce({ publicTranslations: [] });
    await useLocaleStore.getState().setLocale('fr-FR');
    expect(useLocaleStore.getState().locale).toBe('fr-FR');
    expect(useLocaleStore.getState().isRtl).toBe(false);
  });
});

describe('namespaces outside the bundled copy', () => {
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

  it("asks only for the app's namespaces, then fetches another when a key from it is read", async () => {
    mockFetches(LOCALES, [{ key: 'mweb.home.title', value: 'होम' }]);
    await useLocaleStore.getState().hydrate('hi-IN');
    expect(mockRequest.mock.calls[1][1]).toEqual({
      locale: 'hi-IN',
      namespaces: expect.arrayContaining(['mweb']),
    });

    mockRequest.mockResolvedValueOnce({
      publicTranslations: [{ key: 'zzAdmin.page.title', value: 'शीर्षक' }],
    });
    noteTranslationKey('zzAdmin.page.title');
    await settle();

    expect(mockRequest.mock.calls[2][1]).toEqual({ locale: 'hi-IN', namespaces: ['zzAdmin'] });
    expect(useLocaleStore.getState().catalogue).toEqual({
      'mweb.home.title': 'होम',
      'zzAdmin.page.title': 'शीर्षक',
    });
  });

  it('takes the whole catalogue from a server too old to narrow it', async () => {
    mockRequest
      .mockResolvedValueOnce({ publicLocales: LOCALES })
      .mockRejectedValueOnce(new Error('Unknown argument "namespaces"'))
      .mockResolvedValueOnce({ publicTranslations: [{ key: 'mweb.home.title', value: 'होम' }] });
    await useLocaleStore.getState().hydrate('hi-IN');

    expect(mockRequest.mock.calls[2][1]).toEqual({ locale: 'hi-IN' });
    expect(useLocaleStore.getState().catalogue).toEqual({ 'mweb.home.title': 'होम' });
  });

  it('keeps what is loaded and logs it when a later namespace cannot be fetched', async () => {
    const warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => {});
    mockFetches(LOCALES, [{ key: 'mweb.home.title', value: 'होम' }]);
    await useLocaleStore.getState().hydrate('hi-IN');

    // Neither the narrowed query nor the whole catalogue gets through.
    const failure = new Error('offline');
    mockRequest.mockRejectedValueOnce(new Error('offline')).mockRejectedValueOnce(failure);
    noteTranslationKey('zzOffline.page.title');
    await settle();

    expect(warn).toHaveBeenCalledWith('i18n', 'namespace-load', { error: failure });
    expect(useLocaleStore.getState().catalogue).toEqual({ 'mweb.home.title': 'होम' });
    warn.mockRestore();
  });

  it('does not put late rows into another language', async () => {
    mockFetches(LOCALES, []);
    await useLocaleStore.getState().hydrate('hi-IN');
    let answer: (rows: unknown) => void = () => {};
    mockRequest.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    noteTranslationKey('zzLate.page.title');
    await settle();

    useLocaleStore.setState({ locale: 'en-IN', catalogue: {} });
    answer({ publicTranslations: [{ key: 'zzLate.page.title', value: 'पुराना' }] });
    await settle();

    expect(useLocaleStore.getState().catalogue).toEqual({});
  });
});
