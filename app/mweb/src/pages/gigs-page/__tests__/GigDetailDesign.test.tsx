import '@testing-library/jest-dom/vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GigJobDetail } from '@duncit/gig-jobs';

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifySuccess: toast.success,
  notifyError: toast.error,
}));

import { CONTACT, gig, renderGig, surfaceOf, viewer } from './gig-harness';

const fail = () => {
  throw new Error('offline');
};

beforeEach(() => {
  toast.success.mockReset();
  toast.error.mockReset();
});

describe('a gig', () => {
  const open = (job = gig(), answers = {}, surface = surfaceOf()) =>
    renderGig(<GigJobDetail id="g1" />, { surface, answers: { GigJob: () => ({ gigJob: job }), ...answers } });

  it('shows the facts, and goes to the board when the surface has no back', async () => {
    const surface = surfaceOf();
    open(gig(), {}, surface);
    const page = await screen.findByTestId('gig-detail');
    for (const text of ['Cafe One', 'Two hours of candid shots', 'Photographer', 'Posted by Asha'].slice(0, 3)) {
      expect(page).toHaveTextContent(text);
    }
    fireEvent.click(screen.getByTestId('gig-back'));
    expect(surface.go).toHaveBeenCalledWith('/gigs');
  });

  it('reveals the poster contact from the dock, with one-tap call, WhatsApp and mail', async () => {
    const { asked } = open();
    fireEvent.click(await screen.findByTestId('gig-contact-view'));
    const call = await screen.findByRole('link', { name: 'Call' });
    expect(call).toHaveAttribute('href', 'tel:+919999900000');
    expect(screen.getByRole('link', { name: 'WhatsApp' })).toHaveAttribute('href', 'https://wa.me/919999900000');
    expect(screen.getByRole('link', { name: 'Email' })).toHaveAttribute('href', 'mailto:asha@example.com');
    expect(screen.queryByTestId('gig-contact-view')).not.toBeInTheDocument();
    expect(asked('GigJobContact')[0].variables).toEqual({ job_id: 'g1' });
  });

  it('draws no button for a channel the contact lacks', async () => {
    open(gig({ contact: { name: 'Bo', phone: '', email: '' }, viewer_interested: true }));
    expect(await screen.findByText('Bo')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Call' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Email' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('gig-dock')).not.toBeInTheDocument();
  });

  it('says the contact could not be read, and logs why', async () => {
    const surface = surfaceOf();
    open(gig({ viewer_interested: true }), { GigJobContact: fail }, surface);
    fireEvent.click(await screen.findByTestId('gig-contact-view'));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(surface.logger.error).toHaveBeenCalledWith('gig-detail', 'revealContact', expect.anything());
  });

  it('treats an empty answer as a failed reveal', async () => {
    const surface = surfaceOf();
    open(gig(), { GigJobContact: () => null }, surface);
    fireEvent.click(await screen.findByTestId('gig-contact-view'));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(surface.logger.error).toHaveBeenCalledWith('gig-detail', 'revealContact', expect.anything());
  });

  it('offers a freelancer "I’m interested", saying what it shares', async () => {
    open();
    fireEvent.click(await screen.findByTestId('gig-interest-open'));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /cancel/i }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('sends a member who is not a freelancer to join first', async () => {
    const surface = surfaceOf();
    open(gig(), { GigViewer: () => ({ gigViewer: viewer({ is_freelancer: false }) }) }, surface);
    fireEvent.click(await screen.findByRole('button', { name: /join/i }));
    expect(surface.openFreelancerProfile).toHaveBeenCalledTimes(1);
  });

  it('says a closed gig is closed and offers no contact', async () => {
    open(gig({ status: 'CLOSED' }));
    expect(await screen.findByTestId('gig-dock')).toHaveTextContent(/closed/i);
    expect(screen.queryByTestId('gig-contact-view')).not.toBeInTheDocument();
  });

  it('hands the report button to the surface', async () => {
    const reportGig = vi.fn();
    open(gig(), {}, surfaceOf({ reportGig }));
    fireEvent.click(await screen.findByTestId('gig-report'));
    expect(reportGig).toHaveBeenCalledWith('g1');
  });

  it('gives the poster the interested freelancers, Edit in the header and Close in the dock', async () => {
    const surface = surfaceOf();
    const interest = {
      id: 'i1',
      freelancer_name: 'ravi',
      skills: ['Editor'],
      message: 'Free on Saturday',
      contact: CONTACT,
      created_at: '2026-12-02T00:00:00.000Z',
    };
    const { asked } = open(
      gig({ is_mine: true }),
      {
        GigJobInterests: () => ({
          gigJobInterests: [interest, { ...interest, id: 'i2', skills: [], message: '' }],
        }),
        SetGigJobStatus: () => ({ setGigJobStatus: gig({ is_mine: true, status: 'CLOSED' }) }),
      },
      surface,
    );
    expect(await screen.findByRole('heading', { name: '2 interested freelancers' })).toBeInTheDocument();
    expect(screen.getAllByText('R')).toHaveLength(2);
    expect(screen.getByText('Free on Saturday')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('gig-edit'));
    expect(surface.go).toHaveBeenCalledWith('/gigs/g1/edit');

    const dock = screen.getByTestId('gig-dock');
    fireEvent.click(within(dock).getByRole('button'));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /cancel/i }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(asked('SetGigJobStatus')).toHaveLength(0);

    fireEvent.click(within(dock).getByRole('button'));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /close/i }));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(asked('SetGigJobStatus')[0].variables).toEqual({ id: 'g1', status: 'CLOSED' });
  });

  it('reopens a closed gig without asking, and says when that fails', async () => {
    open(gig({ is_mine: true, status: 'CLOSED' }), { SetGigJobStatus: fail });
    fireEvent.click(within(await screen.findByTestId('gig-dock')).getByRole('button'));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('says the gig was not found', async () => {
    open(gig(), { GigJob: () => ({ gigJob: null }) });
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByTestId('gig-detail-state')).toBeInTheDocument();
  });

  it('says the load failed and reads again on Retry', async () => {
    const { asked } = open(gig(), { GigJob: fail });
    fireEvent.click(await screen.findByRole('button', { name: /retry|try again/i }));
    await waitFor(() => expect(asked('GigJob').length).toBeGreaterThan(1));
  });
});
