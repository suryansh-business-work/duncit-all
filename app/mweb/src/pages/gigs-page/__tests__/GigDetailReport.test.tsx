import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { gql } from '@apollo/client';
import { ConfirmProvider } from '@duncit/dialogs';
import { GIG_JOB_INTERESTS_QUERY, GIG_JOB_QUERY, GIG_VIEWER_QUERY, GIG_CATEGORIES_QUERY } from '@duncit/utils';
import { MY_OPEN_REPORT, REPORT_CATEGORIES, REPORT_GIG } from '../../../components/content-report/queries';

const h = vi.hoisted(() => ({ flag: false, notify: vi.fn() }));
vi.mock('../../../hooks/useFeatureFlag', () => ({ useFeatureFlag: (key: string) => key === 'gig_reports' && h.flag }));
vi.mock('../../../app/AppLocationContext', () => ({ useAppLocation: () => ({ locationId: '' }) }));
vi.mock('../../../components/notify', () => ({ notify: h.notify }));

import GigDetailPage from '../GigDetailPage';

const gig = (over: Record<string, unknown> = {}) => ({
  id: 'g1',
  title: 'Photographer wanted',
  category_title: 'Photography',
  roles: ['Photographer'],
  event_type: 'EVENT',
  event_date: null,
  city: 'Lucknow',
  locality: '',
  budget: null,
  openings: 1,
  status: 'CLOSED',
  poster_role: 'HOST',
  poster_name: 'Asha',
  interest_count: 0,
  is_mine: false,
  viewer_interested: false,
  created_at: '2026-12-01T00:00:00.000Z',
  description: '',
  category_id: 'c1',
  location_id: null,
  location: '',
  contact: null,
  ...over,
});

const mocks = (job = gig()): MockedResponse[] => [
  { request: { query: gql(GIG_JOB_QUERY), variables: { id: 'g1' } }, result: { data: { gigJob: job } } },
  {
    request: { query: gql(GIG_VIEWER_QUERY) },
    result: {
      data: { gigViewer: { poster_roles: [], is_freelancer: false, default_contact: { name: '', phone: '', email: '' } } },
    },
  },
  { request: { query: gql(GIG_CATEGORIES_QUERY) }, result: { data: { gigCategories: [] } } },
  // The poster's own gig lists who is interested.
  { request: { query: gql(GIG_JOB_INTERESTS_QUERY), variables: { job_id: 'g1' } }, result: { data: { gigJobInterests: [] } } },
  { request: { query: MY_OPEN_REPORT, variables: { id: 'g1' } }, result: { data: { myOpenReport: null } } },
  {
    request: { query: REPORT_CATEGORIES },
    result: { data: { reportCategories: [{ key: 'SPAM', label: 'Spam', description: '', requires_details: false }] } },
  },
  {
    request: { query: REPORT_GIG, variables: { id: 'g1', reason: 'SPAM', details: '' } },
    result: { data: { reportGig: { id: 'r1', report_no: 'RPT-000007' } } },
  },
];

const open = (job = gig()) =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks(job)}>
      <MemoryRouter initialEntries={['/gigs/g1']}>
        <ConfirmProvider>
          <Routes>
            <Route path="/gigs/:id" element={<GigDetailPage />} />
          </Routes>
        </ConfirmProvider>
      </MemoryRouter>
    </MockedProvider>,
  );

beforeEach(() => {
  h.flag = false;
  h.notify.mockReset();
});

describe('reporting a gig on mWeb', () => {
  it('offers no Report while its switch is off', async () => {
    open();
    await screen.findByTestId('gig-detail');
    expect(screen.queryByTestId('gig-report')).not.toBeInTheDocument();
  });

  it('files the report with Legal and thanks the member with its reference', async () => {
    h.flag = true;
    open();
    fireEvent.click(await screen.findByTestId('gig-report'));
    expect(await screen.findByRole('dialog', { name: 'Report this gig' })).toBeInTheDocument();
    fireEvent.click(await screen.findByLabelText('Spam'));
    fireEvent.click(screen.getByTestId('report-content-submit'));
    await waitFor(() => expect(h.notify).toHaveBeenCalledWith(expect.stringContaining('RPT-000007'), 'success'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('is never offered on the member’s own gig', async () => {
    h.flag = true;
    open(gig({ is_mine: true }));
    await screen.findByTestId('gig-detail');
    expect(screen.queryByTestId('gig-report')).not.toBeInTheDocument();
  });
});
