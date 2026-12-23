import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { mountReputation, q, sentAs, serverError, settingsAnswer, VENUE, type SentOperation } from './reputationFixtures';
import type { ScriptedAnswer } from '../pos/scriptedLink';

const QR = 'data:image/png;base64,iVBORw0KGgo=';
const linkAnswer = (variables: Record<string, unknown>) =>
  q({ venueReviewLink: { source: variables.source, ref: variables.ref ?? '', url: `https://duncit.com/r/venue-1?s=${String(variables.source)}`, qr_data_url: QR } });

const open = (answers: Record<string, ScriptedAnswer> = {}, sent: SentOperation[] = []) =>
  mountReputation({ sent, sectionTab: { value: 'links', onChange: vi.fn() }, answers: { VenueReputationReviewLink: linkAnswer, ...answers } });

const makeQr = async (source?: string, label?: string) => {
  const form = await screen.findByTestId('review-link-form');
  if (source) {
    fireEvent.mouseDown(within(form).getByRole('combobox', { name: 'Placement' }));
    fireEvent.click(screen.getByRole('option', { name: source }));
  }
  if (label) fireEvent.change(within(form).getByRole('textbox', { name: /Label/ }), { target: { value: label } });
  fireEvent.click(within(form).getByRole('button', { name: 'Make QR' }));
  return screen.findByTestId('reputation-qr');
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Review QR: making one', () => {
  it('explains the QR and reads no link before the owner asks for one', async () => {
    const sent: SentOperation[] = [];
    open({}, sent);
    expect(await screen.findByText(/Put a review QR where guests can see it/)).toBeInTheDocument();
    expect(screen.queryByTestId('reputation-links-no-place')).toBeNull();
    expect(sentAs(sent, 'VenueReputationReviewLink')).toHaveLength(0);
  });

  it('makes the venue’s QR with no label, ready to download, print or copy', async () => {
    const sent: SentOperation[] = [];
    open({}, sent);
    const qr = await makeQr();
    expect(within(qr).getByRole('heading', { name: 'At the venue' })).toBeInTheDocument();
    expect(within(qr).getByRole('img', { name: 'Review QR for At the venue' })).toHaveAttribute('src', QR);
    expect(within(qr).getByTestId('reputation-qr-url')).toHaveTextContent('https://duncit.com/r/venue-1?s=VENUE');
    expect(within(qr).queryByTestId('reputation-qr-nfc')).toBeNull();
    const download = within(qr).getByRole('link', { name: 'Download PNG' });
    expect(download).toHaveAttribute('href', QR);
    expect(download).toHaveAttribute('download', 'review-qr-venue.png');
    expect(sentAs(sent, 'VenueReputationReviewLink')).toEqual([{ venue_id: VENUE, source: 'VENUE', ref: null }]);
  });

  it('makes a labelled table QR whose scans are counted on their own', async () => {
    const sent: SentOperation[] = [];
    open({}, sent);
    const qr = await makeQr('On a table', ' T4 ');
    expect(within(qr).getByRole('heading', { name: 'On a table T4' })).toBeInTheDocument();
    expect(within(qr).getByRole('img', { name: 'Review QR for On a table T4' })).toBeInTheDocument();
    expect(within(qr).getByRole('link', { name: 'Download PNG' })).toHaveAttribute('download', 'review-qr-table-T4.png');
    expect(sentAs(sent, 'VenueReputationReviewLink')).toEqual([{ venue_id: VENUE, source: 'TABLE', ref: 'T4' }]);
  });

  it('tells the owner how to put an NFC link on a tag', async () => {
    open();
    const qr = await makeQr('NFC tag');
    expect(within(qr).getByTestId('reputation-qr-nfc')).toHaveTextContent('Write this link to an NFC tag with any NFC writer app.');
  });

  it('asks for the Google place ID while the venue has none', async () => {
    open({ VenueReputationSettings: settingsAnswer({ google_place_id: '' }) });
    expect(await screen.findByTestId('reputation-links-no-place')).toHaveTextContent('Add your Google place ID in Settings');
  });

  it('shows a failed link with Try again', async () => {
    let refuse = true;
    open({ VenueReputationReviewLink: (variables) => (refuse ? serverError('BAD_USER_INPUT', 'Use letters, numbers, - or _ in the label') : linkAnswer(variables)) });
    fireEvent.click(within(await screen.findByTestId('review-link-form')).getByRole('button', { name: 'Make QR' }));
    const alert = await screen.findByTestId('reputation-link-error');
    expect(alert).toHaveTextContent('Use letters, numbers, - or _ in the label');
    refuse = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('reputation-qr')).toBeInTheDocument();
  });
});

describe('Review QR: using it', () => {
  it('prints the page, which shows only the QR', async () => {
    const print = vi.fn();
    vi.stubGlobal('print', print);
    open();
    const qr = await makeQr();
    fireEvent.click(within(qr).getByRole('button', { name: 'Print' }));
    expect(print).toHaveBeenCalledTimes(1);
  });

  it('copies the link and says so', async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(globalThis.navigator, 'clipboard', { configurable: true, value: { writeText } });
    open();
    const qr = await makeQr();
    fireEvent.click(within(qr).getByRole('button', { name: 'Copy link' }));
    expect(await screen.findByText('Link copied')).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith('https://duncit.com/r/venue-1?s=VENUE');
  });

  it('says the copy did not work, and logs it, when the browser refuses the clipboard', async () => {
    const writeText = vi.fn(async () => {
      throw new Error('Clipboard blocked');
    });
    Object.defineProperty(globalThis.navigator, 'clipboard', { configurable: true, value: { writeText } });
    const { host } = open();
    const qr = await makeQr();
    fireEvent.click(within(qr).getByRole('button', { name: 'Copy link' }));
    expect(await screen.findByText('That did not work. Please try again.')).toBeInTheDocument();
    await waitFor(() => expect(host.logger.warn).toHaveBeenCalledWith('venue-smart', 'reputation.copyLink', { error: expect.any(Error) }));
    expect(screen.queryByText('Link copied')).toBeNull();
  });
});
