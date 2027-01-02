/** Screens that had no entrance of their own now use the shared one. */
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import AuthScreenFrame from '../../AuthScreenFrame';
import ClubPodDetailsPage from '../../../pages/club-pod-details-page';
import NotFoundPage from '../../../pages/not-found-page/NotFoundPage';
import { isAnimated } from './isAnimated';

vi.mock('@duncit/pod-details', () => ({
  NO_POD_ACTIONS: {},
  NO_POD_BANNER: {},
  PodDetailsPage: () => <div data-testid="pod-details" />,
}));

describe('shared entrance on screens', () => {
  it('brings the auth column in', () => {
    render(
      <AuthScreenFrame>
        <span>form</span>
      </AuthScreenFrame>,
    );
    expect(isAnimated(screen.getByTestId('auth-screen-frame'))).toBe(true);
  });

  it('brings the not-found entries in one after another', () => {
    render(
      <MemoryRouter>
        <NotFoundPage />
      </MemoryRouter>,
    );
    expect(isAnimated(screen.getByTestId('not-found-title'))).toBe(true);
  });

  it('brings the club pod details page in', () => {
    render(
      <MemoryRouter>
        <ClubPodDetailsPage />
      </MemoryRouter>,
    );
    expect(isAnimated(screen.getByTestId('club-pod-details-page'))).toBe(true);
  });
});
