import { Share } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { VenueReviewSource } from '@/generated/graphql/graphql';
import { renderWithProviders } from '@/utils/test-utils';

import { answerFrom } from '../../cameras/__fixtures__/cameras';
import { SETTINGS } from '../__fixtures__/reputation';
import { ReviewQrSection } from '../links/ReviewQrSection';
import {
  VenueSmartReputationReviewLinkDocument,
  VenueSmartReputationSettingsDocument,
} from '../queries';

const mockRequest = jest.fn();
let mockVenue: { venue_name: string } | null = { venue_name: 'Cafe Blue' };
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock('@/hooks/useFeatureFlag', () => ({ usePublicFeatureFlags: () => undefined }));
jest.mock('@/hooks/useMyVenues', () => ({ useMyVenues: () => ({ venue: mockVenue }) }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));

const URL = 'https://duncit.com/review/64b000000000000000000001?src=table&ref=T4';
const LINK = { venueReviewLink: { url: URL, qr_data_url: 'data:image/png;base64,AAAA' } };
const serve = (link: unknown = LINK, settings = SETTINGS) =>
  mockRequest.mockImplementation(
    answerFrom(
      new Map<unknown, unknown>([
        [VenueSmartReputationSettingsDocument, { venueReputationSettings: settings }],
        [VenueSmartReputationReviewLinkDocument, link],
      ]),
    ),
  );
const render = () => renderWithProviders(<ReviewQrSection venueId="v1" />);
const press = async (testID: string) => {
  const target = screen.getByTestId(testID);
  await act(async () => {
    fireEvent.press(target);
  });
};
const share = jest.spyOn(Share, 'share');

beforeEach(() => {
  mockRequest.mockReset();
  mockVenue = { venue_name: 'Cafe Blue' };
  share.mockReset().mockResolvedValue({ action: 'sharedAction' });
  jest.mocked(Clipboard.setStringAsync).mockReset().mockResolvedValue(true);
  jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});

describe('Review QR', () => {
  it('makes the venue’s QR and shows it with its link', async () => {
    serve();
    render();
    expect(
      screen.getByText(
        'Put a review QR where guests can see it. It offers both Google’s review page and Duncit feedback to everyone.',
      ),
    ).toBeTruthy();
    await press('reputation-links-make');
    expect(mockRequest).toHaveBeenCalledWith(
      VenueSmartReputationReviewLinkDocument,
      { venue_id: 'v1', source: VenueReviewSource.Venue, ref: null },
      { auth: true },
    );
    const qr = screen.getByTestId('reputation-links-qr');
    expect(qr.props.accessibilityLabel).toBe('Review QR for Cafe Blue');
    expect(screen.getByTestId('reputation-links-url')).toHaveTextContent(URL);
    expect(screen.queryByTestId('reputation-links-nfc')).toBeNull();
  });

  it('labels a table’s QR so its scans count apart, and refuses a label over 40 characters', async () => {
    serve();
    render();
    fireEvent.press(screen.getByTestId(`reputation-links-source-${VenueReviewSource.Table}`));
    fireEvent.changeText(screen.getByTestId('field-ref'), 'x'.repeat(41));
    await press('reputation-links-make');
    expect(screen.getByTestId('ref-error')).toHaveTextContent('Keep it under 40 characters');
    expect(mockRequest).not.toHaveBeenCalledWith(
      VenueSmartReputationReviewLinkDocument,
      expect.anything(),
      expect.anything(),
    );
    fireEvent.changeText(screen.getByTestId('field-ref'), ' T4 ');
    await press('reputation-links-make');
    expect(mockRequest).toHaveBeenCalledWith(
      VenueSmartReputationReviewLinkDocument,
      { venue_id: 'v1', source: VenueReviewSource.Table, ref: 'T4' },
      { auth: true },
    );
  });

  it('explains how to use an NFC tag, and drops the QR when the placement changes', async () => {
    serve();
    render();
    fireEvent.press(screen.getByTestId(`reputation-links-source-${VenueReviewSource.Nfc}`));
    await press('reputation-links-make');
    expect(screen.getByTestId('reputation-links-nfc')).toHaveTextContent(
      'Write this link to an NFC tag with any NFC writer app.',
    );
    fireEvent.press(screen.getByTestId(`reputation-links-source-${VenueReviewSource.PosReceipt}`));
    expect(screen.queryByTestId('reputation-links-result')).toBeNull();
  });

  it('shares and copies the link', async () => {
    serve();
    render();
    await press('reputation-links-make');
    await press('reputation-links-share');
    expect(share).toHaveBeenCalledWith({ message: URL, url: URL });
    await press('reputation-links-copy');
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith(URL);
    expect(screen.getByTestId('reputation-links-copied')).toHaveTextContent('Link copied');
  });

  it('says plainly when sharing or copying did not work', async () => {
    serve();
    render();
    await press('reputation-links-make');
    jest.mocked(Clipboard.setStringAsync).mockRejectedValueOnce(new Error(''));
    await press('reputation-links-copy');
    expect(screen.queryByTestId('reputation-links-copied')).toBeNull();
    expect(screen.getByTestId('reputation-links-share-error')).toHaveTextContent(
      'That did not work. Please try again.',
    );
    share.mockRejectedValueOnce(new Error('Share sheet unavailable'));
    await press('reputation-links-share');
    expect(screen.getByTestId('reputation-links-share-error')).toHaveTextContent(
      'Share sheet unavailable',
    );
  });

  it('says so when the QR could not be made', async () => {
    serve(new Error(''));
    render();
    await press('reputation-links-make');
    expect(screen.getByTestId('reputation-links-error')).toHaveTextContent(
      'That did not work. Please try again.',
    );
    expect(screen.queryByTestId('reputation-links-result')).toBeNull();
  });

  it('asks for the Google place id while there is none, and names no venue it does not know', async () => {
    mockVenue = null;
    serve(LINK, { ...SETTINGS, google_place_id: '' });
    render();
    expect(await screen.findByTestId('reputation-links-no-place')).toHaveTextContent(
      'Add your Google place ID in Settings so the QR can open Google’s review page.',
    );
    await press('reputation-links-make');
    expect(screen.getByTestId('reputation-links-qr').props.accessibilityLabel).toBe(
      'Review QR for ',
    );
  });

  it('asks for no place id once one is saved', async () => {
    serve();
    render();
    await press('reputation-links-make');
    expect(screen.queryByTestId('reputation-links-no-place')).toBeNull();
  });
});
