import { fireEvent, screen, within } from '@testing-library/react-native';

import { PublishPageCard } from '@/components/public-page/PublishPageCard';
import { usePublicPage } from '@/components/public-page/usePublicPage';
import { usePublicPageActions } from '@/components/public-page/usePublicPageActions';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/useGoBack', () => ({ useGoBack: () => jest.fn() }));
jest.mock('@/components/public-page/usePublicPage', () => ({ usePublicPage: jest.fn() }));
jest.mock('@/components/public-page/usePublicPageActions', () => ({
  usePublicPageActions: jest.fn(),
}));

const mockPage = usePublicPage as jest.Mock;
const mockActions = usePublicPageActions as jest.Mock;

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

const actions = {
  copy: jest.fn().mockResolvedValue(undefined),
  share: jest.fn().mockResolvedValue(undefined),
  open: jest.fn().mockResolvedValue(undefined),
  downloadQr: jest.fn().mockResolvedValue(undefined),
  downloadPoster: jest.fn().mockResolvedValue(undefined),
  downloadTableLabel: jest.fn().mockResolvedValue(undefined),
  notice: null as null | { text: string; tone: 'success' | 'danger' },
  busy: null as null | 'qr' | 'poster' | 'label',
};

const page = {
  insights: insights as unknown,
  isLoading: false,
  errorKey: null as string | null,
  days: 30,
  setDays: jest.fn(),
  retry: jest.fn(),
  publish: jest.fn().mockResolvedValue(undefined),
  publishing: false,
  publishErrorKey: null as string | null,
};

const card = (
  pageState: Partial<typeof page> = {},
  actionState: Partial<typeof actions> = {},
  kind: 'VENUE' | 'HOST' = 'HOST',
) => {
  mockPage.mockReturnValue({ ...page, ...pageState });
  mockActions.mockReturnValue({ ...actions, ...actionState });
  return renderWithProviders(<PublishPageCard kind={kind} refId="v1" title="Aarav" />);
};

beforeEach(() => jest.clearAllMocks());

describe('PublishPageCard', () => {
  it('shares, copies and opens the published link', () => {
    card();

    expect(screen.getByTestId('public-page-published')).toBeOnTheScreen();
    expect(screen.getByTestId('public-page-link-url')).toHaveTextContent(
      'https://duncit.com/h/aarav',
    );
    fireEvent.press(screen.getByTestId('public-page-share-link'));
    fireEvent.press(screen.getByTestId('public-page-copy-link'));
    fireEvent.press(screen.getByTestId('public-page-open-link'));
    fireEvent.press(screen.getByTestId('public-page-download-qr'));
    fireEvent.press(screen.getByTestId('public-page-download-poster'));
    expect(actions.share).toHaveBeenCalledTimes(1);
    expect(actions.copy).toHaveBeenCalledTimes(1);
    expect(actions.open).toHaveBeenCalledTimes(1);
    expect(actions.downloadQr).toHaveBeenCalledTimes(1);
    expect(actions.downloadPoster).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('public-page-download-table-label')).toBeNull();
    expect(screen.queryByTestId('public-page-notice')).toBeNull();
    // The downloads have a card of their own under the publish card.
    const publishCard = screen.getByTestId('public-page-card');
    expect(within(publishCard).queryByTestId('public-page-download-qr')).toBeNull();
    expect(within(publishCard).getByTestId('public-page-copy-link')).toBeOnTheScreen();
  });

  it('gives a venue its table label and says what happened', () => {
    card({}, { notice: { text: 'Copied', tone: 'success' } }, 'VENUE');

    fireEvent.press(screen.getByTestId('public-page-download-table-label'));
    expect(actions.downloadTableLabel).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('public-page-notice')).toHaveTextContent('Copied');
  });

  it('holds the downloads while a file is being made', () => {
    card({}, { busy: 'poster', notice: { text: 'Failed', tone: 'danger' } }, 'VENUE');

    expect(screen.getByTestId('public-page-download-poster')).toHaveTextContent(/Preparing poster/);
    expect(screen.getByTestId('public-page-download-poster')).toBeDisabled();
    expect(screen.getByTestId('public-page-download-qr')).toBeDisabled();
    expect(screen.getByTestId('public-page-download-table-label')).toBeDisabled();
    expect(screen.getByTestId('public-page-notice')).toHaveTextContent('Failed');
  });

  it('names the table label while it is being made', () => {
    card({}, { busy: 'label' }, 'VENUE');

    expect(screen.getByTestId('public-page-download-table-label')).toHaveTextContent(/Preparing/);
  });

  it('opens Page tracking from its row and changes the period', () => {
    card({ isLoading: true });

    expect(screen.getByTestId('public-page-tracking')).toHaveTextContent(
      /214 link opens · 9 booked/,
    );
    expect(screen.queryByTestId('public-page-stats')).toBeNull();
    fireEvent.press(screen.getByTestId('public-page-tracking'));
    expect(screen.getByTestId('public-page-stats')).toBeOnTheScreen();
    expect(screen.getByTestId('public-page-stats-loading')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('public-page-range-7'));
    expect(page.setDays).toHaveBeenCalledWith(7);
    expect(screen.getByTestId('public-page-tracking-sheet-title')).toHaveTextContent(
      'Page tracking',
    );
    fireEvent.press(screen.getByTestId('public-page-tracking-sheet-back'));
    expect(screen.queryByTestId('public-page-stats')).toBeNull();
  });

  it('has no spinner once the numbers are in', () => {
    card();

    fireEvent.press(screen.getByTestId('public-page-tracking'));
    expect(screen.queryByTestId('public-page-stats-loading')).toBeNull();
    expect(screen.getByTestId('public-page-sources')).toHaveTextContent(/WhatsApp/);
  });

  it('shows a skeleton, then an error that can be retried', () => {
    card({ insights: null, isLoading: true });
    expect(screen.getByTestId('public-page-loading')).toBeOnTheScreen();

    card({ insights: null, errorKey: 'publicPage.card.loadFailed' });
    fireEvent.press(screen.getByTestId('public-page-retry'));
    expect(page.retry).toHaveBeenCalledTimes(1);
  });

  it('publishes a page that is not published yet', () => {
    card({
      insights: { ...insights, published: false, link: null },
      publishErrorKey: 'publicPage.card.publishFailed',
    });

    expect(screen.getByTestId('public-page-publish-error')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('public-page-publish'));
    expect(page.publish).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('public-page-published')).toBeNull();
  });
});
