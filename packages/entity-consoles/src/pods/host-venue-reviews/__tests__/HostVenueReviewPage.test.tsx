import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import type { MockedResponse } from '@apollo/client/testing';
import { Route } from 'react-router';
import { renderWithProviders } from '../../../../__tests__/testkit';
import HostVenueReviewPage from '../HostVenueReviewPage';
import { DECIDE_HOST_VENUE_REVIEW, HOST_VENUE_REVIEW, RECHECK_HOST_VENUE_REVIEW } from '../queries';
import { POD_ID, makePlace, makeReview } from './fixtures';

const load = (review = makeReview()): MockedResponse => ({
  request: { query: HOST_VENUE_REVIEW, variables: { pod_doc_id: POD_ID } },
  result: { data: { hostVenueReview: review } },
});

const decide = (
  approve: boolean,
  reasons: string[],
  reason: string | null,
  review: ReturnType<typeof makeReview>,
): MockedResponse => ({
  request: { query: DECIDE_HOST_VENUE_REVIEW, variables: { pod_doc_id: POD_ID, approve, reasons, reason } },
  result: { data: { decideHostVenueReview: review } },
});

const check = (name: string) => fireEvent.click(screen.getByRole('checkbox', { name }));

const open = (mocks: MockedResponse[]) =>
  renderWithProviders(<></>, {
    mocks,
    initialEntries: [`/host-venue-reviews/${POD_ID}`],
    routes: <Route path="/host-venue-reviews/:id" element={<HostVenueReviewPage />} />,
  });

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('HostVenueReviewPage', () => {
  it('shows what the host sent, both checks and Google’s live record with its attribution', async () => {
    open([load()]);

    expect(await screen.findByText('Opposite the city library')).toBeInTheDocument();
    expect(screen.getByText('18% of the host amount')).toBeInTheDocument();
    expect(screen.getByTestId('ai-confidence')).toHaveTextContent('82/100');
    expect(screen.getByRole('progressbar', { name: 'AI confidence that the venue exists' })).toHaveAttribute('aria-valuenow', '82');
    expect(screen.getByText('Two independent listings mention the cafe at this address.')).toBeInTheDocument();
    expect(screen.getByText('Found on Google')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Host photo 1 of the venue' })).toHaveAttribute('src', 'https://cdn.example.test/terrace.jpg');
    expect(screen.getByText('Google Business listing')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'R. Verma' })).toHaveAttribute('href', 'https://maps.example.test/author');
    expect(screen.getByText('Google Maps')).toBeInTheDocument();
    expect(screen.queryByText(/temporarily closed/)).not.toBeInTheDocument();
  });

  it('says so when there is no Google record, no score and no photo', async () => {
    open([
      load(
        makeReview({ google_place: null, image_urls: [], ai_summary: '', ai_checked_at: null }, { ai_confidence: null, google_status: null }),
      ),
    ]);

    expect(await screen.findByText('Google has no record to show for this venue. Check the address by hand.')).toBeInTheDocument();
    expect(screen.getByTestId('ai-confidence')).toHaveTextContent('Not scored');
    expect(screen.getByText('Not checked yet')).toBeInTheDocument();
    expect(screen.getByText('The host uploaded no photos.')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar', { name: 'AI confidence that the venue exists' })).not.toBeInTheDocument();
  });

  it('warns that Google reports the business closed, for an address with no map link or author link', async () => {
    const place = makePlace({
      is_business: false,
      maps_url: null,
      business_status: 'CLOSED_PERMANENTLY',
      photos: [{ url: 'https://photos.example.test/2.jpg', author_name: 'K. Rao', author_url: null }],
    });
    open([load(makeReview({ google_place: place }))]);

    expect(await screen.findByText('Google reports this business as permanently closed.')).toBeInTheDocument();
    expect(screen.getByText('Address, not a business listing')).toBeInTheDocument();
    expect(screen.getByText('K. Rao')).not.toHaveAttribute('href');
  });

  it('approves once and shows who decided', async () => {
    const approved = makeReview({ decided_by_name: 'Meera Shah', decided_at: '2027-01-02T10:00:00.000Z' }, { review_status: 'APPROVED' });
    open([load(), decide(true, [], null, approved)]);

    await screen.findByRole('button', { name: 'Approve venue' });
    click('Approve venue');

    expect(await screen.findByText(/Approved by Meera Shah on/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Approve venue' })).not.toBeInTheDocument();
  });

  it('rejects only once a reason is chosen, with an optional description beside a set reason', async () => {
    const text = 'No venue photos. Add clear photos of the space.';
    const rejected = makeReview({ rejection_reason: text }, { review_status: 'REJECTED' });
    open([load(), decide(false, ['NO_PHOTOS'], null, rejected)]);

    await screen.findByRole('button', { name: 'Reject' });
    click('Reject');
    click('Cancel');
    click('Reject');
    click('Send rejection');
    expect(await screen.findByText('Choose at least one reason.')).toBeInTheDocument();

    check('No photos');
    check('Venue cannot be found');
    check('Venue cannot be found');
    expect(screen.getByLabelText('Additional description (optional)')).not.toBeRequired();
    click('Send rejection');
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.getByText(/Rejected by — on/)).toBeInTheDocument();
  });

  it('makes the description mandatory for Other, and keeps it within 500 characters', async () => {
    const reason = 'The address is a private home';
    const rejected = makeReview({ rejection_reason: reason }, { review_status: 'REJECTED' });
    open([load(), decide(false, ['OTHER'], reason, rejected)]);

    await screen.findByRole('button', { name: 'Reject' });
    click('Reject');
    check('Other');
    const field = screen.getByRole('textbox', { name: /Reason for the host/ });
    expect(field).toBeRequired();
    click('Send rejection');
    expect(await screen.findByText('Write 5 to 500 characters.')).toBeInTheDocument();

    fireEvent.change(field, { target: { value: 'x'.repeat(501) } });
    click('Send rejection');
    expect(await screen.findByText('Keep it within 500 characters.')).toBeInTheDocument();

    fireEvent.change(field, { target: { value: `  ${reason}  ` } });
    click('Send rejection');
    expect(await screen.findByText(reason)).toBeInTheDocument();
  });

  it('lists earlier decisions with what was sent and why', async () => {
    const rounds = [
      {
        status: 'REJECTED' as const,
        decided_at: '2027-01-01T10:00:00.000Z',
        decided_by_name: 'Meera Shah',
        reason_codes: ['NO_PHOTOS' as const, 'OTHER' as const],
        note: 'Send a photo of the hall',
        venue_name: 'The Terrace',
        venue_address: '14 Vipul Khand',
      },
      {
        status: 'APPROVED' as const,
        decided_at: '2027-01-01T12:00:00.000Z',
        decided_by_name: '',
        reason_codes: [],
        note: '',
        venue_name: 'The Terrace Room',
        venue_address: '',
      },
    ];
    open([load(makeReview({ rounds }))]);

    expect(await screen.findByText('Earlier decisions')).toBeInTheDocument();
    expect(screen.getByText(/Rejected by Meera Shah on/)).toBeInTheDocument();
    expect(screen.getByText('The Terrace, 14 Vipul Khand')).toBeInTheDocument();
    expect(screen.getByText('No photos, Other')).toBeInTheDocument();
    expect(screen.getByText('Send a photo of the hall')).toBeInTheDocument();
    expect(screen.getByText(/Approved by — on/)).toBeInTheDocument();
  });

  it('shows a refused decision and keeps the request open', async () => {
    const refused: MockedResponse = {
      request: { query: DECIDE_HOST_VENUE_REVIEW, variables: { pod_doc_id: POD_ID, approve: true, reasons: [], reason: null } },
      result: { errors: [new GraphQLError('This venue has already been decided')] },
    };
    open([load(), refused]);

    await screen.findByRole('button', { name: 'Approve venue' });
    click('Approve venue');

    expect(await screen.findByText('This venue has already been decided')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Approve venue' })).toBeEnabled();
  });

  it('runs the checks again and shows the new answer', async () => {
    const again: MockedResponse = {
      request: { query: RECHECK_HOST_VENUE_REVIEW, variables: { pod_doc_id: POD_ID } },
      result: { data: { recheckHostVenueReview: makeReview({}, { ai_confidence: 40 }) } },
    };
    open([load(), again]);

    await screen.findByRole('button', { name: 'Check again' });
    click('Check again');

    await waitFor(() => expect(screen.getByTestId('ai-confidence')).toHaveTextContent('40/100'));
  });

  it('keeps the loaded record on screen when a check or a decision answers with nothing', async () => {
    const checked = vi.fn(() => ({ data: { recheckHostVenueReview: null } }));
    const decided = vi.fn(() => ({ data: { decideHostVenueReview: null } }));
    open([
      load(),
      { request: { query: RECHECK_HOST_VENUE_REVIEW, variables: { pod_doc_id: POD_ID } }, result: checked },
      {
        request: { query: DECIDE_HOST_VENUE_REVIEW, variables: { pod_doc_id: POD_ID, approve: true, reasons: [], reason: null } },
        result: decided,
      },
    ]);

    await screen.findByRole('button', { name: 'Check again' });
    click('Check again');
    await waitFor(() => expect(checked).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Approve venue' })).toBeEnabled());
    click('Approve venue');
    await waitFor(() => expect(decided).toHaveBeenCalled());

    await waitFor(() => expect(screen.getByRole('button', { name: 'Approve venue' })).toBeEnabled());
    expect(screen.getByTestId('ai-confidence')).toHaveTextContent('82/100');
    expect(screen.queryByText(/Approved by/)).not.toBeInTheDocument();
  });

  it('shows why the request could not be loaded', async () => {
    open([
      {
        request: { query: HOST_VENUE_REVIEW, variables: { pod_doc_id: POD_ID } },
        result: { errors: [new GraphQLError('Host venue request not found')] },
      },
    ]);

    expect(await screen.findByText('Host venue request not found')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Approve venue' })).not.toBeInTheDocument();
  });
});
