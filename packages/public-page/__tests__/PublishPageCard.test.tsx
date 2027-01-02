/**
 * "Publish your page": publish once, then the tracked link, its downloads and
 * its numbers — and a refusal is told why, never a blank card.
 */
import { MockedProvider } from '@apollo/client/testing/react';
import { type MockedResponse } from '@apollo/client/testing';
import { fireEvent, render, screen, waitForElementToBeRemoved, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PublishPageCard, type PublishPageCardProps } from '../src/PublishPageCard';
import { VENUE_TABLE_LABEL } from '../src/queries';
import {
  insights,
  pageError,
  pageMock,
  publishMock,
  publishRefused,
  setNavigator,
  stubDownloads,
  stubViewport,
  unpublished,
} from './support/fixtures';

const logError = vi.hoisted(() => vi.fn());
vi.mock('@duncit/logs', async (orig) => ({
  ...(await orig<object>()),
  createLogger: () => ({ error: logError, warn: vi.fn(), info: vi.fn(), debug: vi.fn() }),
}));

const mount = (mocks: MockedResponse[], props: PublishPageCardProps = { kind: 'HOST', title: 'Asha Rao' }) =>
  render(
    <MockedProvider mocks={mocks}>
      <PublishPageCard {...props} />
    </MockedProvider>,
  );

afterEach(() => {
  vi.restoreAllMocks();
  logError.mockReset();
  setNavigator('clipboard', undefined);
  setNavigator('share', undefined);
});

describe('before the page is published', () => {
  it('waits on a placeholder, publishes, then shows the link', async () => {
    mount([pageMock(unpublished()), publishMock, pageMock(insights())]);
    expect(screen.getByTestId('public-page-loading')).toBeInTheDocument();

    const publish = await screen.findByTestId('public-page-publish');
    expect(screen.getByTestId('public-page-title')).toHaveTextContent('Publish your host page');
    expect(screen.queryByTestId('public-page-published')).not.toBeInTheDocument();
    fireEvent.click(publish);

    expect(await screen.findByText('Publishing…')).toBeInTheDocument();
    expect(await screen.findByRole('textbox', { name: 'Your page link' })).toHaveValue('https://duncit.com/p/asha');
    expect(screen.getByTestId('public-page-published')).toHaveTextContent('Published');
    expect(logError).not.toHaveBeenCalled();
  });

  it('says why a publish was refused and logs it', async () => {
    mount([pageMock(unpublished()), publishRefused]);
    fireEvent.click(await screen.findByTestId('public-page-publish'));

    expect(await screen.findByTestId('public-page-publish-error')).toHaveTextContent(
      'Your host page can be published once you are an approved host.',
    );
    expect(logError).toHaveBeenCalledWith('publicPage', 'publish', expect.objectContaining({ kind: 'HOST' }));
  });

  it('asks nothing of the server for a venue that has no id yet', () => {
    mount([], { kind: 'VENUE', title: 'Blue Tokai' });
    expect(screen.queryByTestId('public-page-loading')).not.toBeInTheDocument();
    expect(screen.getByTestId('public-page-title')).toHaveTextContent('Publish your venue');
    expect(screen.getByRole('button', { name: 'Publish' })).toBeEnabled();
  });

  it('still offers Publish when the server says published but sends no link', async () => {
    mount([pageMock(insights({ link: null }))]);
    expect(await screen.findByTestId('public-page-publish')).toBeInTheDocument();
    expect(screen.queryByTestId('public-page-link-panel')).not.toBeInTheDocument();
  });
});

describe('a page that will not load', () => {
  it('names the reason and loads again on Retry', async () => {
    mount([pageError('FAILED_PRECONDITION'), pageMock(insights())]);
    expect(await screen.findByTestId('public-page-error')).toHaveTextContent(
      'Your venue can be published once it is approved and active.',
    );
    fireEvent.click(screen.getByTestId('public-page-retry'));

    expect(await screen.findByTestId('public-page-link-panel')).toBeInTheDocument();
    expect(screen.queryByTestId('public-page-error')).not.toBeInTheDocument();
  });

  it('falls back to a plain sentence for any other failure', async () => {
    mount([pageError('INTERNAL_SERVER_ERROR')]);
    expect(await screen.findByTestId('public-page-error')).toHaveTextContent(
      "We couldn't load your page. Please try again.",
    );
  });
});

describe('a published page on a wide screen', () => {
  it('shows the numbers and reloads them for another period', async () => {
    mount([
      pageMock(insights()),
      pageMock(
        insights({ stats: { total_clicks: 2, unique_visitors: 1, platforms: [], cities: [] } }),
        { days: 7 },
      ),
    ]);
    expect(await screen.findByTestId('public-page-stat-clicks')).toHaveTextContent('12');
    expect(screen.queryByTestId('public-page-download-table-label')).not.toBeInTheDocument();

    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Period' }));
    fireEvent.click(screen.getByRole('option', { name: 'Last 7 days' }));
    // The last figures stay up while the new period loads: no placeholder in between.
    expect(screen.queryByTestId('public-page-loading')).not.toBeInTheDocument();
    expect(screen.getByTestId('public-page-stat-clicks')).toHaveTextContent('12');

    await screen.findByText('2');
    expect(screen.getByTestId('public-page-stat-clicks')).toHaveTextContent('2');
  });

  it('announces a copied link and lets the notice be closed', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setNavigator('clipboard', { writeText });
    mount([pageMock(insights())]);
    fireEvent.click(await screen.findByTestId('public-page-copy-link'));

    const notice = await screen.findByRole('alert');
    expect(notice).toHaveTextContent('Link copied');
    expect(writeText).toHaveBeenCalledWith('https://duncit.com/p/asha');
    fireEvent.click(within(notice).getByRole('button', { name: 'Close' }));
    await waitForElementToBeRemoved(() => screen.queryByText('Link copied'));
  });

  it('saves the QR, and a venue its table label with the food headline', async () => {
    const names = stubDownloads();
    mount(
      [
        pageMock(insights({ offers_food: true }), { kind: 'VENUE', refId: 'v1' }),
        {
          request: {
            query: VENUE_TABLE_LABEL,
            variables: { venueId: 'v1', headline: 'Scan to see the Menu & pods happening here' },
          },
          result: { data: { myVenueTableLabelPdfBase64: 'cGRm' } },
        },
      ],
      { kind: 'VENUE', refId: 'v1', title: 'Blue Tokai' },
    );
    fireEvent.click(await screen.findByTestId('public-page-download-qr'));
    fireEvent.click(screen.getByTestId('public-page-download-table-label'));

    await vi.waitFor(() => expect(names).toEqual(['blue-tokai-qr.png', 'blue-tokai-table-label.pdf']));
  });
});

describe('a published page on a phone', () => {
  it.each([
    ['the page is not published', pageMock(unpublished()), 'public-page-publish'],
    ['it will not load', pageError('INTERNAL_SERVER_ERROR'), 'public-page-error'],
    ['the server sends no link', pageMock(insights({ link: null })), 'public-page-publish'],
  ])('draws no download card while %s', async (_, mock, shown) => {
    stubViewport(true);
    mount([mock]);
    expect(screen.queryByTestId('public-page-rows')).not.toBeInTheDocument();
    expect(await screen.findByTestId(shown)).toBeInTheDocument();
    expect(screen.queryByTestId('public-page-rows')).not.toBeInTheDocument();
  });

  it('saves the QR and the venue table label from the rows', async () => {
    stubViewport(true);
    const names = stubDownloads();
    mount(
      [
        pageMock(insights(), { kind: 'VENUE', refId: 'v1' }),
        {
          request: {
            query: VENUE_TABLE_LABEL,
            variables: { venueId: 'v1', headline: 'Scan to see the pods happening here' },
          },
          result: { data: { myVenueTableLabelPdfBase64: 'cGRm' } },
        },
      ],
      { kind: 'VENUE', refId: 'v1', title: 'Blue Tokai' },
    );
    fireEvent.click(await screen.findByTestId('public-page-download-qr'));
    fireEvent.click(screen.getByTestId('public-page-download-table-label'));

    await vi.waitFor(() => expect(names).toEqual(['blue-tokai-qr.png', 'blue-tokai-table-label.pdf']));
  });

  it('shares through the browser sheet and keeps the numbers behind one row', async () => {
    stubViewport(true);
    const share = vi.fn().mockResolvedValue(undefined);
    setNavigator('share', share);
    mount([pageMock(insights())]);

    fireEvent.click(await screen.findByTestId('public-page-share-link'));
    expect(share).toHaveBeenCalledWith({ text: 'Check out Asha Rao on Duncit: https://duncit.com/p/asha' });
    expect(screen.getByTestId('public-page-link')).toHaveTextContent('https://duncit.com/p/asha');
    expect(screen.queryByTestId('public-page-stats')).not.toBeInTheDocument();
    expect(screen.getByTestId('public-page-tracking')).toHaveTextContent('12 link opens · 3 booked');
    // The downloads and the numbers have a card of their own under the publish card.
    const card = screen.getByTestId('public-page-card');
    expect(card).not.toContainElement(screen.getByTestId('public-page-rows'));
    fireEvent.click(screen.getByTestId('public-page-tracking'));
    expect(screen.getByTestId('public-page-stats')).toBeInTheDocument();
  });
});
