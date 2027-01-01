import { act, fireEvent, render, screen, waitFor, waitForElementToBeRemoved } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PublishPageCard } from '@duncit/public-page';

const query = vi.fn();
const publishMutation = vi.fn();
const refetch = vi.fn();
let queryState: Record<string, unknown> = {};
let publishState: Record<string, unknown> = {};

vi.mock('@apollo/client/react', () => ({
  useQuery: () => queryState,
  useMutation: () => [publishMutation, publishState],
  useApolloClient: () => ({ query }),
}));
vi.mock('@duncit/app-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/app-settings')>()),
  useTranslation: () => ({ t: (key: string) => key }),
}));

const originalMatchMedia = globalThis.matchMedia;

const setPhone = (matches: boolean) => {
  globalThis.matchMedia = ((media: string) => ({
    matches,
    media,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  })) as typeof globalThis.matchMedia;
};

const insights = {
  published: true,
  offers_food: false,
  link: { url: 'https://duncit.com/h/aarav', qr_data_url: 'data:image/png;base64,QUJD' },
  stats: {
    total_clicks: 214,
    unique_visitors: 150,
    platforms: [{ label: 'WhatsApp', count: 90 }],
    cities: [{ label: 'Lucknow', count: 120 }],
  },
  funnel: { steps: [{ step: 'PAID', count: 9 }], conversion_rate: 4.2 },
};

const setShare = (share?: unknown) => {
  Object.defineProperty(globalThis.navigator, 'share', { value: share, configurable: true });
};
const writeText = vi.fn();

beforeEach(() => {
  queryState = { data: { myPublicPage: insights }, loading: false, error: undefined, refetch };
  publishState = { loading: false, error: undefined };
  Object.defineProperty(globalThis.navigator, 'clipboard', {
    value: { writeText },
    configurable: true,
  });
  writeText.mockResolvedValue(undefined);
  setPhone(true);
  setShare(undefined);
});

afterEach(() => {
  vi.clearAllMocks();
  globalThis.matchMedia = originalMatchMedia;
  setShare(undefined);
});

const card = (kind: 'HOST' | 'VENUE' = 'HOST') =>
  render(
    <PublishPageCard kind={kind} refId={kind === 'VENUE' ? 'v1' : undefined} title="Aarav" />,
  );

describe('PublishPageCard on a phone', () => {
  it('leads with Share where the browser has a share sheet', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    setShare(share);
    card();

    expect(screen.getByTestId('public-page-link')).toHaveTextContent('https://duncit.com/h/aarav');
    expect(screen.getByTestId('public-page-open-link')).toHaveAttribute(
      'href',
      'https://duncit.com/h/aarav',
    );
    await act(async () => {
      fireEvent.click(screen.getByTestId('public-page-share-link'));
    });
    expect(share).toHaveBeenCalledWith({ text: 'publicPage.link.shareMessage' });
    expect(writeText).not.toHaveBeenCalled();
  });

  it('stays quiet when the share sheet is closed, and copies when sharing fails', async () => {
    const closed = Object.assign(new Error('closed'), { name: 'AbortError' });
    const share = vi.fn().mockRejectedValueOnce(closed).mockRejectedValueOnce(new Error('denied'));
    setShare(share);
    card();

    await act(async () => {
      fireEvent.click(screen.getByTestId('public-page-share-link'));
    });
    expect(writeText).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByTestId('public-page-share-link'));
    });
    expect(writeText).toHaveBeenCalledWith('https://duncit.com/h/aarav');
    expect(screen.getByText('publicPage.link.copied')).toBeInTheDocument();
  });

  it('has no Share button without a share sheet, and Copy still works', async () => {
    card();

    expect(screen.queryByTestId('public-page-share-link')).not.toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByTestId('public-page-copy-link'));
    });
    expect(writeText).toHaveBeenCalledWith('https://duncit.com/h/aarav');
  });

  it('opens Page tracking from its row, with the period as chips', async () => {
    card();

    expect(screen.getByTestId('public-page-tracking')).toHaveTextContent(
      'publicPage.stats.clicks 214 · publicPage.stats.paid 9',
    );
    expect(screen.queryByTestId('public-page-stats')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('public-page-tracking'));
    expect(screen.getByTestId('public-page-stats')).toBeInTheDocument();
    expect(screen.getByTestId('public-page-range-30')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('public-page-range-7')).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(screen.getByTestId('public-page-range-7'));
    expect(screen.getByTestId('public-page-range-7')).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByTestId('public-page-tracking-close'));
    await waitForElementToBeRemoved(() => screen.queryByTestId('public-page-stats'));
    fireEvent.click(screen.getByTestId('public-page-tracking'));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitForElementToBeRemoved(() => screen.queryByTestId('public-page-stats'));
  });

  it('gives a venue a table label row and waits while a file is made', async () => {
    let finish: (value: unknown) => void = () => undefined;
    query.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    card('VENUE');

    fireEvent.click(screen.getByTestId('public-page-download-poster'));
    expect(screen.getByTestId('public-page-download-poster')).toHaveTextContent(
      'publicPage.link.preparingPoster',
    );
    await act(async () => finish({ data: {} }));
    expect(screen.getByText('publicPage.link.posterFailed')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('public-page-download-table-label'));
    expect(screen.getByTestId('public-page-download-table-label')).toHaveTextContent(
      'publicPage.link.preparingTableLabel',
    );
    await act(async () => finish({ data: {} }));
    await waitFor(() =>
      expect(screen.getByText('publicPage.link.tableLabelFailed')).toBeInTheDocument(),
    );
  });

  it('has no table label row on a host page', () => {
    card();

    expect(screen.queryByTestId('public-page-download-table-label')).not.toBeInTheDocument();
    expect(screen.getByTestId('public-page-download-qr')).toBeInTheDocument();
    expect(screen.getByTestId('public-page-published')).toBeInTheDocument();
  });
});

describe('PublishPageCard on a wide screen', () => {
  it('keeps the numbers on the card with the period as a list', () => {
    setPhone(false);
    card('VENUE');

    expect(screen.getByTestId('public-page-stats')).toBeInTheDocument();
    expect(screen.getByTestId('public-page-range')).toHaveValue('30');
    expect(screen.queryByTestId('public-page-range-chips')).not.toBeInTheDocument();
    expect(screen.queryByTestId('public-page-tracking')).not.toBeInTheDocument();
    expect(screen.getByTestId('public-page-download-table-label')).toBeInTheDocument();
  });

  it('offers to publish a page that is not published yet', () => {
    queryState = {
      data: { myPublicPage: { ...insights, published: false, link: null } },
      loading: false,
      refetch,
    };
    card('VENUE');

    expect(screen.getByTestId('public-page-title')).toHaveTextContent('publicPage.card.venueTitle');
    expect(screen.queryByTestId('public-page-published')).not.toBeInTheDocument();
    expect(screen.getByTestId('public-page-publish')).toBeInTheDocument();
  });
});

describe('PublishPageCard states', () => {
  it('shows a skeleton while the page is being read', () => {
    queryState = { data: undefined, loading: true, refetch };
    card();

    expect(screen.getByTestId('public-page-loading')).toBeInTheDocument();
  });

  it('says why the page could not be read and retries', () => {
    queryState = { data: undefined, loading: false, error: new Error('offline'), refetch };
    card();

    expect(screen.getByTestId('public-page-error')).toHaveTextContent('publicPage.card.loadFailed');
    fireEvent.click(screen.getByTestId('public-page-retry'));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('publishes on the button and reports a failed publish', async () => {
    queryState = {
      data: { myPublicPage: { ...insights, published: false, link: null } },
      loading: false,
      refetch,
    };
    publishState = { loading: false, error: new Error('no') };
    publishMutation.mockResolvedValue({});
    card();

    expect(screen.getByTestId('public-page-publish-error')).toHaveTextContent(
      'publicPage.card.publishFailed',
    );
    await act(async () => {
      fireEvent.click(screen.getByTestId('public-page-publish'));
    });
    expect(publishMutation).toHaveBeenCalledWith({ variables: { kind: 'HOST', refId: null } });
  });

  it('shows the publish button busy while publishing', () => {
    queryState = {
      data: { myPublicPage: { ...insights, published: false, link: null } },
      loading: false,
      refetch,
    };
    publishState = { loading: true, error: undefined };
    card();

    expect(screen.getByTestId('public-page-publish')).toHaveTextContent('publicPage.card.publishing');
  });

  it('says when copying fails', async () => {
    writeText.mockRejectedValue(new Error('blocked'));
    card();

    await act(async () => {
      fireEvent.click(screen.getByTestId('public-page-copy-link'));
    });
    expect(screen.getByText('publicPage.link.copyFailed')).toBeInTheDocument();
  });

  it('changes the period from the list and waits on both files on a wide screen', async () => {
    setPhone(false);
    let finish: (value: unknown) => void = () => undefined;
    query.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    card('VENUE');

    fireEvent.mouseDown(screen.getByRole('combobox'));
    fireEvent.click(screen.getByRole('option', { name: 'publicPage.range.week' }));
    expect(screen.getByTestId('public-page-range')).toHaveValue('7');

    fireEvent.click(screen.getByTestId('public-page-download-poster'));
    expect(screen.getByTestId('public-page-download-poster')).toHaveTextContent(
      'publicPage.link.preparingPoster',
    );
    await act(async () => finish({ data: {} }));
    fireEvent.click(screen.getByTestId('public-page-download-table-label'));
    expect(screen.getByTestId('public-page-download-table-label')).toHaveTextContent(
      'publicPage.link.preparingTableLabel',
    );
    await act(async () => finish({ data: {} }));
    fireEvent.click(screen.getByTestId('public-page-download-qr'));
    fireEvent.click(screen.getByTestId('public-page-copy-link'));
  });
});
