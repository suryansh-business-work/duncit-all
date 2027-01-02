/**
 * What the owner does with a published link. Every failure is announced and
 * logged — a download that silently did nothing reads as a broken button.
 */
import type { ReactNode } from 'react';
import { MockedProvider } from '@apollo/client/testing/react';
import { type MockedResponse } from '@apollo/client/testing';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PUBLIC_PAGE_POSTER, VENUE_TABLE_LABEL } from '../src/queries';
import { usePublicPageActions } from '../src/usePublicPageActions';
import { LINK, setNavigator, stubDownloads } from './support/fixtures';

const logError = vi.hoisted(() => vi.fn());
vi.mock('@duncit/logs', async (orig) => ({
  ...(await orig<object>()),
  createLogger: () => ({ error: logError, warn: vi.fn(), info: vi.fn(), debug: vi.fn() }),
}));

type Options = Parameters<typeof usePublicPageActions>[0];

const HOST: Options = { kind: 'HOST', title: 'Asha Rao' };
const VENUE: Options = { kind: 'VENUE', refId: 'v1', title: 'Blue Tokai' };

const mount = (options: Options, mocks: MockedResponse[] = []) =>
  renderHook(() => usePublicPageActions(options), {
    wrapper: ({ children }: { children: ReactNode }) => <MockedProvider mocks={mocks}>{children}</MockedProvider>,
  });

const posterRequest = {
  query: PUBLIC_PAGE_POSTER,
  variables: {
    kind: 'HOST' as const,
    refId: null,
    copy: { headline: 'Scan to join my next pod', footer: 'Find your people on Duncit' },
  },
};

const labelRequest = {
  query: VENUE_TABLE_LABEL,
  variables: { venueId: 'v1', headline: 'Scan to see the pods happening here' },
};

let names: string[] = [];

beforeEach(() => {
  names = stubDownloads();
});

afterEach(() => {
  vi.restoreAllMocks();
  logError.mockReset();
  setNavigator('clipboard', undefined);
  setNavigator('share', undefined);
});

describe('copy and share', () => {
  it('announces a copy that the browser refused', async () => {
    setNavigator('clipboard', { writeText: vi.fn().mockRejectedValue(new Error('denied')) });
    const { result } = mount(HOST);
    await act(() => result.current.copyLink(LINK));

    expect(result.current.notice).toEqual({
      severity: 'error',
      message: "We couldn't copy the link. Please copy it by hand.",
    });
    expect(logError).toHaveBeenCalledWith('publicPage', 'copyLink', expect.objectContaining({ kind: 'HOST' }));
    act(() => result.current.clearNotice());
    expect(result.current.notice).toBeNull();
  });

  it('stays quiet when the share sheet is closed without a pick', async () => {
    setNavigator('share', vi.fn().mockRejectedValue(Object.assign(new Error('closed'), { name: 'AbortError' })));
    const { result } = mount(HOST);
    await act(() => result.current.shareLink(LINK));

    expect(result.current.notice).toBeNull();
    expect(logError).not.toHaveBeenCalled();
  });

  it('copies the link instead when sharing fails', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setNavigator('share', vi.fn().mockRejectedValue(new Error('not allowed')));
    setNavigator('clipboard', { writeText });
    const { result } = mount(HOST);
    await act(() => result.current.shareLink(LINK));

    expect(writeText).toHaveBeenCalledWith(LINK.url);
    expect(result.current.notice).toEqual({ severity: 'success', message: 'Link copied' });
    expect(logError).toHaveBeenCalledWith('publicPage', 'shareLink', expect.objectContaining({ kind: 'HOST' }));
  });
});

describe('the QR image', () => {
  it('announces a QR that cannot be decoded, and saves nothing', () => {
    const { result } = mount(HOST);
    act(() => result.current.downloadQr({ ...LINK, qr_data_url: 'data:image/png;base64,***' }));

    expect(result.current.notice).toEqual({ severity: 'error', message: "We couldn't save the QR code. Please try again." });
    expect(names).toEqual([]);
  });
});

describe('the A4 poster', () => {
  const FAILED = { severity: 'error', message: "We couldn't make the poster. Please try again." };

  it('downloads the PDF under the page name', async () => {
    const { result } = mount(HOST, [{ request: posterRequest, result: { data: { myPublicPagePosterPdfBase64: 'cGRm' } }, delay: 30 }]);
    act(() => {
      result.current.downloadPoster();
    });
    expect(result.current.posterLoading).toBe(true);

    await waitFor(() => expect(result.current.posterLoading).toBe(false));
    expect(names).toEqual(['asha-rao-poster.pdf']);
    expect(result.current.notice).toBeNull();
  });

  it.each<[string, MockedResponse]>([
    ['an empty file', { request: posterRequest, result: { data: { myPublicPagePosterPdfBase64: '' } } }],
    ['a failed request', { request: posterRequest, error: new Error('down') }],
  ])('announces %s', async (_case, mock) => {
    const { result } = mount(HOST, [mock]);
    await act(() => result.current.downloadPoster());

    expect(result.current.notice).toEqual(FAILED);
    expect(result.current.posterLoading).toBe(false);
    expect(names).toEqual([]);
    expect(logError).toHaveBeenCalledWith('publicPage', 'downloadPoster', expect.objectContaining({ kind: 'HOST' }));
  });
});

describe('a venue table label', () => {
  const FAILED = { severity: 'error', message: "We couldn't make the table label. Please try again." };

  it.each<[string, MockedResponse]>([
    ['an empty file', { request: labelRequest, result: { data: { myVenueTableLabelPdfBase64: '' } } }],
    ['a failed request', { request: labelRequest, error: new Error('down') }],
  ])('announces %s', async (_case, mock) => {
    const { result } = mount(VENUE, [mock]);
    await act(() => result.current.downloadTableLabel());

    expect(result.current.notice).toEqual(FAILED);
    expect(result.current.tableLabelLoading).toBe(false);
    expect(names).toEqual([]);
  });

  it('is not asked for without a venue', async () => {
    const { result } = mount({ kind: 'VENUE', title: 'Blue Tokai' });
    await act(() => result.current.downloadTableLabel());

    expect(result.current.notice).toBeNull();
    expect(logError).not.toHaveBeenCalled();
    expect(names).toEqual([]);
  });
});
