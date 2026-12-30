import { afterEach, beforeEach, vi } from 'vitest';
import { cleanup, configure, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';

import { App } from '../../app/App';
import { createStoreClient } from '../../app/apolloClient';
import { storeRoutes } from '../../app/router';
import { STORAGE_KEYS, writeStored } from '../../lib/storage';
import { NAVIGATION, SETTINGS, cartOf } from './fixtures';

type Variables = Record<string, unknown>;
/** The data an operation answers with, or a function of what it was asked. Throw to answer with an error. */
export type Answers = Record<string, unknown>;

const APP_SETTINGS = {
  date_format: 'dd MMM yyyy',
  time_format: 'hh:mm a',
  time_zone: 'Asia/Kolkata',
  time_source: 'SERVER',
  custom_time: null,
  custom_time_set_at: null,
  server_time: '2026-12-26T10:00:00.000Z',
  min_signup_age: 18,
  draft_retention_days: 3,
  happening_nearby_days: 7,
  __typename: 'PublicAppSettings',
};

const BASE: Answers = {
  EcommStoreSettings: { storeSettings: SETTINGS },
  EcommStoreNavigation: { storeNavigation: NAVIGATION },
  PublicAppSettings: { publicAppSettings: APP_SETTINGS },
  PublicLocales: { publicLocales: [] },
  PublicTranslations: { publicTranslations: [] },
  PublicNamespaceTranslations: { publicTranslations: [] },
  EcommStoreWishlistIds: { storeWishlistIds: [] },
  EcommStoreCart: { storeCart: cartOf([]) },
  EcommStoreBanners: { storeBanners: [] },
  EcommStoreOfferPopup: { storeOfferPopup: null },
  EcommStoreCartSuggestions: { storeCartSuggestions: [] },
  EcommStoreMyBreeds: { storeMyBreeds: [] },
  EcommStoreProductPairs: { storeProductPairs: [] },
};

/** A signed-in shopper: the stored token, and the profile the server answers it with. */
export function signInAs(profile: Record<string, unknown> = {}): Answers {
  writeStored(STORAGE_KEYS.token, 'token-1');
  return {
    EcommStoreMe: { me: { __typename: 'User', user_id: 'user-1', first_name: 'Aarav', last_name: 'Sharma', email: 'aarav@example.com', phone_number: '9000000000', locale: 'en', pet_profile: null, ...profile } },
  };
}

// The router builds a Request per navigation, and Node's own refuses the signal jsdom makes.
const NodeRequest = globalThis.Request;
class RouterRequest extends NodeRequest {
  constructor(input: RequestInfo | URL, { signal: _jsdomSignal, ...init }: RequestInit = {}) {
    super(input, init);
  }
}

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });

// The first test to open a page also loads its code, which a busy CI machine takes over a second to do.
configure({ asyncUtilTimeout: 5000 });

/** Registers the browser stand-ins every page test needs. Call once at the top of a test file. */
export function setUpStoreApp(): void {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    writeStored(STORAGE_KEYS.onboarded, '1');
    writeStored(STORAGE_KEYS.locationAsked, new Date().toDateString());
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined }));
    vi.stubGlobal('Request', RouterRequest);
    vi.stubGlobal('scrollTo', () => undefined);
    vi.stubGlobal('ResizeObserver', class { observe() { return undefined; } unobserve() { return undefined; } disconnect() { return undefined; } });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
}

/**
 * The whole store at an address, drawn by the real app, router and Apollo
 * client. Only the network is replaced: `answers` gives each operation's data.
 */
export async function openStore(path: string, answers: Answers = {}) {
  const asked: { name: string; variables: Variables }[] = [];
  const all: Answers = { ...BASE, ...answers };
  vi.stubGlobal('fetch', async (_url: string, init?: RequestInit) => {
    const { operationName: name, variables = {} } = JSON.parse(String(init?.body ?? '{}')) as { operationName?: string; variables?: Variables };
    if (!name) return json({ data: {} });
    asked.push({ name, variables });
    const answer = all[name];
    if (answer === undefined) return json({ errors: [{ message: `No answer for ${name}` }] });
    try {
      return json({ data: typeof answer === 'function' ? await (answer as (v: Variables) => unknown)(variables) : answer });
    } catch (error) {
      return json({ errors: [{ message: (error as Error).message, extensions: (error as { extensions?: unknown }).extensions }] });
    }
  });
  const router = createMemoryRouter(storeRoutes, { initialEntries: [path] });
  const user = userEvent.setup();
  const view = render(
    <App client={createStoreClient()}>
      <RouterProvider router={router} />
    </App>,
  );
  // Hidden while the location question is up over it.
  await screen.findByRole('main', { hidden: true });
  return {
    ...view,
    user,
    router,
    asked: (name: string) => asked.filter((op) => op.name === name).map((op) => op.variables),
    /** The page's address now. */
    at: () => `${router.state.location.pathname}${router.state.location.search}`,
  };
}
