// @vitest-environment jsdom
import { memo } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import type { FlatCatalogue, Locale } from '@duncit/i18n';

const { useQueryMock } = vi.hoisted(() => ({ useQueryMock: vi.fn() }));

vi.mock('@apollo/client', () => ({
  gql: (strings: TemplateStringsArray) => strings,
}));
vi.mock('@apollo/client/react', () => ({
  useQuery: useQueryMock,
}));

// Import AFTER the mock is registered.
const { LocaleProvider, PUBLIC_LOCALES, PUBLIC_NAMESPACE_TRANSLATIONS, PUBLIC_TRANSLATIONS, useTranslation } = await import(
  '../src/useTranslation'
);

const EN: Locale = { code: 'en-IN', label: 'English', is_default: true };

const FALLBACK: FlatCatalogue = {
  'app.hello': 'Bundled hello',
  'app.items.one': '{count} item',
  'app.items.other': '{count} items',
};

function Harness() {
  const { t, has } = useTranslation();
  return (
    <div>
      <span data-testid="hello">{t('app.hello')}</span>
      <span data-testid="items">{t('app.items', { count: 3 })}</span>
      <span data-testid="ghost">{t('app.ghost')}</span>
      <span data-testid="has-hello">{String(has('app.hello'))}</span>
      <span data-testid="has-ghost">{String(has('app.ghost'))}</span>
    </div>
  );
}

const text = (id: string) => screen.getByTestId(id).textContent;

beforeEach(() => {
  useQueryMock.mockReset();
  globalThis.localStorage.clear();
  useQueryMock.mockImplementation((document: unknown, options: Record<string, unknown>) => {
    if (document === PUBLIC_LOCALES) return { data: { publicLocales: [EN] } };
    // The whole catalogue is asked for only when the narrowed one fails.
    if (document === PUBLIC_TRANSLATIONS) return { data: undefined };
    if (document !== PUBLIC_NAMESPACE_TRANSLATIONS) throw new Error('unexpected query');
    if (options.skip === true) return { data: undefined };
    return { data: { publicTranslations: [{ key: 'app.hello', value: 'Server hello' }] } };
  });
});

afterEach(() => {
  cleanup();
});

describe('LocaleProvider — onKeyRead', () => {
  it('reports every key the page looks up, found or not, through t and has', () => {
    const read = vi.fn<(key: string) => void>();
    render(
      <LocaleProvider fallback={FALLBACK} onKeyRead={read}>
        <Harness />
      </LocaleProvider>,
    );

    expect(text('hello')).toBe('Server hello');
    expect(text('items')).toBe('3 items');
    expect(text('ghost')).toBe('app.ghost');
    expect(text('has-hello')).toBe('true');
    expect(text('has-ghost')).toBe('false');
    // A plural is reported under its base key; the server render keeps the .one / .other rows beneath it.
    expect(new Set(read.mock.calls.map(([key]) => key))).toEqual(new Set(['app.hello', 'app.items', 'app.ghost']));
  });

  it('draws exactly the copy it draws without a listener', () => {
    const { container: plain } = render(
      <LocaleProvider fallback={FALLBACK}>
        <Harness />
      </LocaleProvider>,
    );
    const withoutListener = plain.innerHTML;
    cleanup();

    const { container: reporting } = render(
      <LocaleProvider fallback={FALLBACK} onKeyRead={vi.fn()}>
        <Harness />
      </LocaleProvider>,
    );
    expect(reporting.innerHTML).toBe(withoutListener);
  });
});

describe('LocaleProvider — a key from a namespace the surface does not ship', () => {
  const LOCALES = { data: { publicLocales: [EN] } };
  const ROWS = { data: { publicTranslations: [{ key: 'app.hello', value: 'Server hello' }] } };

  // A new context value re-renders every consumer on the page, which closes an
  // open menu or rebuilds a table row under the user's pointer.
  it.each([
    ['the locale list never arrives', { data: undefined }],
    ['the extra copy is still on its way', LOCALES],
  ])('leaves consumers alone while %s', async (_case, localeAnswer) => {
    useQueryMock.mockImplementation((document: unknown, options: { skip?: boolean; variables?: { namespaces?: string[] } }) => {
      if (document === PUBLIC_LOCALES) return localeAnswer;
      if (options.skip || !options.variables?.namespaces?.includes('app')) return { data: undefined };
      return ROWS;
    });
    const rendered = vi.fn();
    const Reader = memo(function Reader() {
      const { t } = useTranslation();
      rendered();
      return <span data-testid="other">{t('other.title')}</span>;
    });

    await act(async () => {
      render(
        <LocaleProvider fallback={FALLBACK}>
          <Reader />
        </LocaleProvider>,
      );
    });

    expect(text('other')).toBe('other.title');
    expect(rendered).toHaveBeenCalledTimes(1);
  });
});
