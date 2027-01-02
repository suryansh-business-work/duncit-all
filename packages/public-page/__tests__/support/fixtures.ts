import { type MockedResponse } from '@apollo/client/testing';
import type { PublicPageInsights, PublicPageKind, PublicPageLink } from '@duncit/utils';
import { vi } from 'vitest';
import { MY_PUBLIC_PAGE, PUBLISH_PUBLIC_PAGE } from '../../src/queries';

export const LINK: PublicPageLink = {
  url: 'https://duncit.com/p/asha',
  code: 'asha',
  qr_data_url: 'data:image/png;base64,aGVsbG8=',
};

export const insights = (over: Partial<PublicPageInsights> = {}): PublicPageInsights => ({
  published: true,
  offers_food: false,
  link: LINK,
  stats: {
    total_clicks: 12,
    unique_visitors: 9,
    platforms: [{ label: 'Instagram', count: 7 }],
    cities: [{ label: 'Lucknow', count: 5 }],
  },
  funnel: {
    steps: [
      { step: 'SIGNED_UP', count: 4 },
      { step: 'PAID', count: 3 },
    ],
    conversion_rate: 25,
  },
  ...over,
});

export const unpublished = () => insights({ published: false, link: null, stats: null, funnel: null });

interface PageVars {
  kind?: PublicPageKind;
  refId?: string | null;
  days?: number;
}

export const pageMock = (data: PublicPageInsights, { kind = 'HOST', refId = null, days = 30 }: PageVars = {}): MockedResponse => ({
  request: { query: MY_PUBLIC_PAGE, variables: { kind, refId, days } },
  result: { data: { myPublicPage: data } },
});

export const pageError = (code: string): MockedResponse => ({
  request: { query: MY_PUBLIC_PAGE, variables: { kind: 'HOST', refId: null, days: 30 } },
  result: { errors: [{ message: 'refused', extensions: { code } }] },
});

const PUBLISH_REQUEST = { query: PUBLISH_PUBLIC_PAGE, variables: { kind: 'HOST', refId: null } };

export const publishMock: MockedResponse = {
  request: PUBLISH_REQUEST,
  result: { data: { publishPublicPage: LINK } },
  delay: 30,
};

export const publishRefused: MockedResponse = {
  request: PUBLISH_REQUEST,
  result: { errors: [{ message: 'refused', extensions: { code: 'FORBIDDEN' } }] },
};

/** jsdom has no matchMedia; this one answers every max-width query with `phone`. */
export function stubViewport(phone: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: phone && query.includes('max-width'),
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  }));
}

/** Catches the browser downloads: the anchor's file name, without jsdom navigating. */
export function stubDownloads(): string[] {
  const names: string[] = [];
  URL.createObjectURL = vi.fn(() => 'blob:file');
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    names.push(this.download);
  });
  return names;
}

export function setNavigator(key: 'clipboard' | 'share', value: object | undefined) {
  Object.defineProperty(globalThis.navigator, key, { configurable: true, value });
}
