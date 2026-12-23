import '@testing-library/jest-dom/vitest';
import { Suspense } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useParams } from 'react-router';
import { venueFeedbackRoutes } from '../AppRoutes/venueFeedbackRoutes';

/*
  Under test: where Reviews & ratings live and who may open them, with the
  real sign-in guard. The review QR's page opens signed out; the feedback form
  and the history need a session, and a signed-out visitor is sent to sign in
  with the page parked in `?redirect`, so they land back on it.
*/
vi.mock('../../pages/venue-feedback/VenueReviewLandingPage', () => ({
  default: function Landing() {
    return <p>landing {useParams().venueId}</p>;
  },
}));
vi.mock('../../pages/venue-feedback/VenueFeedbackPage', () => ({
  default: function Form() {
    return <p>form {useParams().venueId}</p>;
  },
}));
vi.mock('../../pages/venue-feedback/VenueFeedbackHistoryPage', () => ({ default: () => <p>history</p> }));

function Where() {
  const location = useLocation();
  return <p data-testid="where">{`${location.pathname}${location.search}`}</p>;
}

const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Suspense fallback={null}>
        <Routes>
          {venueFeedbackRoutes()}
          <Route path="/login" element={<p>login</p>} />
        </Routes>
      </Suspense>
      <Where />
    </MemoryRouter>,
  );

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('venueFeedbackRoutes', () => {
  it('opens the review QR page signed out, keeping the QR’s source and label', async () => {
    open('/review/v1?src=table&ref=T4');
    expect(await screen.findByText('landing v1')).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent('/review/v1?src=table&ref=T4');
  });

  it.each([
    ['/venue/v1/feedback', 'form v1'],
    ['/venue-feedback', 'history'],
  ])('opens %s for a signed-in member', async (path, page) => {
    localStorage.setItem('token', 't');
    open(path);
    expect(await screen.findByText(page)).toBeInTheDocument();
  });

  it.each(['/venue/v1/feedback', '/venue-feedback'])('sends a signed-out visitor of %s to sign in and back', async (path) => {
    open(path);
    expect(await screen.findByText('login')).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent(`/login?redirect=${encodeURIComponent(path)}`);
  });
});
