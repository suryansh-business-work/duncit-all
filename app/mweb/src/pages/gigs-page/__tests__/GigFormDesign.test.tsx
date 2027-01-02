import '@testing-library/jest-dom/vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FreelancerProfileEditor, GigJobEditor } from '@duncit/gig-jobs';

import { CONTACT, gig, renderGig, surfaceOf } from './gig-harness';

const fail = () => {
  throw new Error('offline');
};

describe('posting a gig in three steps', () => {
  const edit = (answers = {}, surface = surfaceOf({ back: vi.fn() })) =>
    renderGig(<GigJobEditor id="g1" />, {
      surface,
      answers: {
        GigJob: () => ({ gigJob: gig({ is_mine: true, contact: CONTACT }) }),
        UpdateGigJob: () => ({ updateGigJob: gig({ is_mine: true }) }),
        ...answers,
      },
    });
  const forward = () => fireEvent.click(screen.getByTestId('gig-form-submit'));

  it('walks what, when and where, then contact, and saves only at the end', async () => {
    const surface = surfaceOf({ back: vi.fn() });
    const { asked } = edit({}, surface);
    await screen.findByTestId('gig-job-form');
    expect(screen.getByRole('button', { name: /next: when and where/i })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Form steps' }).children).toHaveLength(3);
    fireEvent.click(screen.getByTestId('gig-back'));
    expect(surface.back).toHaveBeenCalledTimes(1);

    forward();
    await screen.findByRole('button', { name: /next: contact/i });
    fireEvent.click(within(screen.getByTestId('gig-job-form')).getByRole('button', { name: 'Back' }));
    expect(await screen.findByRole('button', { name: /next: when and where/i })).toBeInTheDocument();

    forward();
    await screen.findByRole('button', { name: /next: contact/i });
    forward();
    await screen.findByTestId('gig-form-phone');
    expect(asked('UpdateGigJob')).toHaveLength(0);
    forward();
    await waitFor(() => expect(asked('UpdateGigJob')).toHaveLength(1));
    await waitFor(() => expect(surface.go).toHaveBeenCalledWith('/gigs/g1'));
  });

  it('cancels from the first step back to the gig', async () => {
    const surface = surfaceOf();
    edit({}, surface);
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    expect(surface.go).toHaveBeenCalledWith('/gigs/g1');
  });

  it('picks the category as a tile and the roles as pills, dropping what the category lacks', async () => {
    edit();
    const group = await screen.findByTestId('gig-form-roles');
    const photographer = within(group).getByRole('button', { name: 'Photographer' });
    expect(photographer).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(photographer);
    await waitFor(() => expect(photographer).toHaveAttribute('aria-pressed', 'false'));
    fireEvent.click(photographer);
    await waitFor(() => expect(photographer).toHaveAttribute('aria-pressed', 'true'));

    const role = screen.getByRole('button', { name: /venue/i });
    fireEvent.click(role);
    await waitFor(() => expect(role).toHaveAttribute('aria-pressed', 'true'));

    const food = screen.getByRole('button', { name: 'Food & Catering' });
    fireEvent.click(food);
    await waitFor(() => expect(within(group).getByRole('button', { name: 'Chef' })).toBeInTheDocument());
    expect(food).toHaveAttribute('aria-pressed', 'true');
    // The roles were dropped with the category, so the first step no longer passes.
    forward();
    await waitFor(() => expect(group).toHaveTextContent(/role/i));
    expect(screen.queryByRole('button', { name: /next: contact/i })).not.toBeInTheDocument();
  });

  it('goes back to the step holding a field refused at the send', async () => {
    const { asked } = edit({ GigJob: () => ({ gigJob: gig({ is_mine: true, contact: { name: '', phone: '', email: '' } }) }) });
    await screen.findByTestId('gig-job-form');
    forward();
    await screen.findByRole('button', { name: /next: contact/i });
    forward();
    await screen.findByTestId('gig-form-phone');
    forward();
    await waitFor(() => expect(screen.getByTestId('gig-job-form')).toHaveTextContent(/required|enter|valid/i));
    expect(screen.getByTestId('gig-form-phone')).toBeInTheDocument();
    expect(asked('UpdateGigJob')).toHaveLength(0);
  });

  it('names what is missing on a new gig, under each choice', async () => {
    const { asked } = renderGig(<GigJobEditor />);
    const category = await screen.findByTestId('gig-form-category');
    expect(screen.getByTestId('gig-form-roles')).toHaveTextContent('Choose a category first');
    forward();
    await waitFor(() => expect(category).toHaveTextContent(/category/i));
    await waitFor(() => expect(category.querySelector('.Mui-error')).not.toBeNull());
    expect(screen.queryByRole('button', { name: /next: contact/i })).not.toBeInTheDocument();
    expect(asked('CreateGigJob')).toHaveLength(0);
  });

  it('refuses a stored posting role the form does not offer', async () => {
    edit({ GigJob: () => ({ gigJob: gig({ is_mine: true, poster_role: 'NOBODY', contact: CONTACT }) }) });
    const role = await screen.findByTestId('gig-form-role');
    forward();
    await waitFor(() => expect(role.querySelector('.Mui-error')).not.toBeNull());
  });

  it('shows why a save was refused', async () => {
    edit({ UpdateGigJob: fail });
    await screen.findByTestId('gig-job-form');
    forward();
    await screen.findByRole('button', { name: /next: contact/i });
    forward();
    await screen.findByTestId('gig-form-phone');
    forward();
    expect(await screen.findByTestId('gig-form-error')).toBeInTheDocument();
  });
});

describe('the freelancer profile', () => {
  it('opens under the shared header with its way back', async () => {
    const surface = surfaceOf({ back: vi.fn() });
    renderGig(<FreelancerProfileEditor />, { surface });
    expect(await screen.findByTestId('freelancer-editor')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('gig-back'));
    expect(surface.back).toHaveBeenCalledTimes(1);
  });
});
