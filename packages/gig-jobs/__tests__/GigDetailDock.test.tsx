/** The bar at the foot of a gig: exactly what this viewer can do on it. */
import type { ComponentProps } from 'react';
import { createLogger } from '@duncit/logs';
import type { GigJob } from '@duncit/utils';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import GigDetailDock from '../src/detail/GigDetailDock';
import { GigSurfaceProvider } from '../src/GigSurfaceProvider';

// Both have their own Apollo work; the dock only decides when they are on screen.
vi.mock('../src/detail/GigOwnerActions', () => ({
  default: ({ job }: { job: GigJob }) => <button type="button">owner actions for {job.id}</button>,
}));
vi.mock('../src/detail/InterestDialog', () => ({
  default: ({ open, onClose }: { open: boolean; onClose: () => void }) =>
    open ? (
      <button type="button" onClick={onClose}>
        close interest dialog
      </button>
    ) : null,
}));

const job: GigJob = {
  id: 'g1',
  title: 'Photographer for a workshop',
  category_title: 'Photography',
  category_id: 'c1',
  roles: ['Photographer'],
  event_type: 'WORKSHOP',
  city: 'Lucknow',
  openings: 1,
  status: 'OPEN',
  poster_role: 'HOST',
  poster_name: 'Asha',
  interest_count: 0,
  is_mine: false,
  viewer_interested: false,
  created_at: '2026-12-01T10:00:00.000Z',
  description: 'Two hours',
  location: 'Gomti Nagar',
};

const openFreelancerProfile = vi.fn();

const mount = (over: Partial<ComponentProps<typeof GigDetailDock>>) =>
  render(
    <GigSurfaceProvider value={{ go: vi.fn(), openFreelancerProfile, logger: createLogger('gig-jobs-test') }}>
      <GigDetailDock job={job} action="INTEREST" onReveal={null} revealing={false} revealFailed={false} {...over} />
    </GigSurfaceProvider>,
  );

describe('the gig dock', () => {
  it('offers interest and the contact, and opens and closes the confirm', () => {
    const onReveal = vi.fn();
    mount({ onReveal });
    expect(screen.getByTestId('gig-dock')).toHaveTextContent('Your profile goes to the poster, and you get their contact.');
    expect(screen.queryByRole('button', { name: 'close interest dialog' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('gig-contact-view'));
    expect(onReveal).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('gig-interest-open'));
    fireEvent.click(screen.getByRole('button', { name: 'close interest dialog' }));
    expect(screen.queryByRole('button', { name: 'close interest dialog' })).not.toBeInTheDocument();
  });

  it('sends a non-freelancer to set up a profile first', () => {
    mount({ action: 'JOIN_AS_FREELANCER' });
    expect(screen.getByTestId('gig-dock')).toHaveTextContent('Set up your freelancer profile');
    fireEvent.click(screen.getByRole('button', { name: 'Join as a freelancer to apply' }));
    expect(openFreelancerProfile).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('gig-contact-view')).not.toBeInTheDocument();
  });

  it('gives the poster their own actions, with no contact note', () => {
    mount({ action: 'MANAGE', job: { ...job, is_mine: true } });
    expect(screen.getByRole('button', { name: 'owner actions for g1' })).toBeInTheDocument();
    expect(screen.getByTestId('gig-dock')).not.toHaveTextContent('Tap View contact');
    expect(screen.queryByTestId('gig-interest-open')).not.toBeInTheDocument();
  });

  it('says a closed gig takes no more interest, and offers nothing', () => {
    mount({ action: 'CLOSED' });
    expect(screen.getByTestId('gig-dock')).toHaveTextContent('This gig is closed to new interest.');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('is not drawn once the contact is already on the page', () => {
    mount({ action: 'CONTACT_SHARED' });
    expect(screen.queryByTestId('gig-dock')).not.toBeInTheDocument();
  });

  it('says the contact is hidden while it can still be asked for', () => {
    mount({ action: 'CONTACT_SHARED', onReveal: vi.fn() });
    expect(screen.getByTestId('gig-dock')).toHaveTextContent('Tap View contact to see the poster’s phone and email.');
    expect(screen.getByTestId('gig-contact-view')).toBeEnabled();
  });

  it('blocks a second ask while one runs, and reports a failed one', () => {
    mount({ onReveal: vi.fn(), revealing: true, revealFailed: true });
    expect(screen.getByTestId('gig-contact-view')).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent('We could not load the contact. Please try again.');
  });
});
