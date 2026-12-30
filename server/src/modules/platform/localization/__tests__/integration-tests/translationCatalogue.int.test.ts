/**
 * The catalogue held in memory: built once, retired by every kind of write,
 * rebuilt behind an old answer, and narrowed to the namespaces an app asks for.
 */
import { LocaleModel, TranslationModel } from '../../localization.model';
import { localizationService } from '../../localization.service';
import { forgetCatalogues, publicCatalogue } from '../../translationCatalogue';

const keys = async (locale: string, namespaces?: string[] | null) =>
  (await publicCatalogue(locale, namespaces)).map((entry) => `${entry.key}=${entry.value}`).sort();

let builds: jest.SpyInstance;

beforeEach(async () => {
  forgetCatalogues();
  await LocaleModel.create({ code: 'en', label: 'English', is_default: true });
  await LocaleModel.create({ code: 'hi', label: 'Hindi' });
  await TranslationModel.create({ key: 'mweb.home.title', values: { en: 'Home', hi: 'होम' } });
  await TranslationModel.create({ key: 'shell.nav.back', values: { en: 'Back' } });
  await TranslationModel.create({ key: 'tech.page.title', values: { en: 'Tech' } });
  builds = jest.spyOn(localizationService, 'publicTranslations');
});

afterEach(() => {
  builds.mockRestore();
  jest.useRealTimers();
});

describe('publicCatalogue', () => {
  it('answers with the whole catalogue, merged over the default language', async () => {
    await expect(keys(' hi ')).resolves.toEqual(['mweb.home.title=होम', 'shell.nav.back=Back', 'tech.page.title=Tech']);
    await expect(keys('hi', [])).resolves.toHaveLength(3);
    await expect(keys('hi', null)).resolves.toHaveLength(3);
  });

  it('narrows to the asked namespaces, each listed once', async () => {
    await expect(keys('en', ['mweb', 'shell', 'mweb', 'nothing'])).resolves.toEqual([
      'mweb.home.title=Home',
      'shell.nav.back=Back',
    ]);
    await expect(keys('en', ['nothing'])).resolves.toEqual([]);
  });

  it('reads the database once for requests that arrive together and afterwards', async () => {
    await Promise.all([publicCatalogue('en'), publicCatalogue('en', ['mweb'])]);
    await publicCatalogue('en', ['tech']);
    expect(builds).toHaveBeenCalledTimes(1);
  });

  it('refuses a blank locale every time, without remembering the refusal', async () => {
    await expect(publicCatalogue('  ')).rejects.toThrow('A locale code is required');
    await expect(publicCatalogue('  ')).rejects.toThrow('A locale code is required');
    expect(builds).toHaveBeenCalledTimes(2);
  });

  it.each<[string, () => Promise<unknown>]>([
    ['an upsert from the admin table', () => localizationService.upsertTranslation({ key: 'mweb.home.title', values: [{ locale: 'en', value: 'Start' }] })],
    ['a delete', () => localizationService.deleteTranslation('mweb.home.title')],
    ['a bulk write', () => TranslationModel.bulkWrite([{ updateOne: { filter: { key: 'mweb.home.title' }, update: { $set: { 'values.en': 'Start' } } } }])],
    ['newly imported keys', () => localizationService.importTranslationKeys('en', [{ key: 'mweb.home.new', value: 'New' }])],
    ['an update of many rows', () => TranslationModel.updateMany({}, { $set: { description: 'x' } })],
    ['a saved document', async () => (await TranslationModel.findOne({ key: 'shell.nav.back' }))?.save()],
    ['a change to a language', () => LocaleModel.updateOne({ code: 'hi' }, { $set: { label: 'हिन्दी' } })],
  ])('builds again after %s', async (_name, write) => {
    await publicCatalogue('en');
    await write();
    await publicCatalogue('en');
    expect(builds.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it('shows an edit on the very next request', async () => {
    await publicCatalogue('en');
    await localizationService.upsertTranslation({ key: 'mweb.home.title', values: [{ locale: 'en', value: 'Start' }] });
    await expect(keys('en', ['mweb'])).resolves.toEqual(['mweb.home.title=Start']);
  });

  it('serves an old answer at once and has the new one for the next request', async () => {
    jest.useFakeTimers({ now: Date.now(), doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'setInterval'] });
    await publicCatalogue('en');
    // A write that goes round mongoose: only the age of the answer can catch it.
    await TranslationModel.collection.updateOne({ key: 'tech.page.title' }, { $set: { 'values.en': 'Technology' } });
    await expect(keys('en', ['tech'])).resolves.toEqual(['tech.page.title=Tech']);

    jest.setSystemTime(Date.now() + 61_000);
    await expect(keys('en', ['tech'])).resolves.toEqual(['tech.page.title=Tech']);
    await expect(keys('en', ['tech'])).resolves.toEqual(['tech.page.title=Tech']);
    expect(builds).toHaveBeenCalledTimes(2);
    await builds.mock.results[1].value;
    await new Promise((resolve) => setImmediate(resolve));
    await expect(keys('en', ['tech'])).resolves.toEqual(['tech.page.title=Technology']);
  });

  it.each<unknown>([new Error('mongo went away'), 'gone'])('keeps the old answer when rebuilding it fails with %s', async (failure) => {
    jest.useFakeTimers({ now: Date.now(), doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'setInterval'] });
    await publicCatalogue('en');
    builds.mockRejectedValueOnce(failure);
    jest.setSystemTime(Date.now() + 61_000);
    await expect(keys('en', ['tech'])).resolves.toEqual(['tech.page.title=Tech']);
    await new Promise((resolve) => setImmediate(resolve));
    await expect(keys('en', ['tech'])).resolves.toEqual(['tech.page.title=Tech']);
  });

  it('keeps the newer answer when an older build fails after it was replaced', async () => {
    let fail: (reason: Error) => void = () => undefined;
    builds.mockImplementationOnce(() => new Promise((_resolve, reject) => (fail = reject)));
    const older = publicCatalogue('en');
    await localizationService.upsertTranslation({ key: 'mweb.home.title', values: [{ locale: 'en', value: 'Start' }] });
    await expect(keys('en', ['mweb'])).resolves.toEqual(['mweb.home.title=Start']);

    fail(new Error('mongo went away'));
    await expect(older).rejects.toThrow('mongo went away');

    builds.mockClear();
    await expect(keys('en', ['mweb'])).resolves.toEqual(['mweb.home.title=Start']);
    expect(builds).not.toHaveBeenCalled();
  });

  it('holds only so many locale codes, so made-up ones cannot fill memory', async () => {
    await publicCatalogue('en');
    for (let index = 0; index < 16; index += 1) await publicCatalogue(`zz-${index}00`);
    builds.mockClear();
    await publicCatalogue('zz-1500');
    expect(builds).not.toHaveBeenCalled();
    await publicCatalogue('en');
    expect(builds).toHaveBeenCalledTimes(1);
  });
});
