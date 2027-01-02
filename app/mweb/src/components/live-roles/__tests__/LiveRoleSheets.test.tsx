import { fireEvent, screen } from '@testing-library/react';
import { HOST_SCAN_POD_TICKET, mwebHostPodLabels } from '@duncit/host-pod-actions';
import { describe, expect, it, vi } from 'vitest';
import { MWEB_FALLBACK_FLAT } from '../../../i18n/fallback';
import LiveRoleSheets from '../LiveRoleSheets';
import { livePod, renderLive, settle, ticket, ticketMock, tree } from './fixtures';

const labels = mwebHostPodLabels((key: string) => MWEB_FALLBACK_FLAT[key] ?? key);

const scanned = {
  request: { query: HOST_SCAN_POD_TICKET, variables: () => true },
  result: {
    data: {
      hostScanPodTicket: {
        __typename: 'HostTicketScanResult',
        ok: true,
        message: 'Checked in',
        already_checked_in: true,
        requires_companions: false,
        companions_required: 0,
        companions: [],
        ticket: null,
        attendee: null,
      },
    },
  },
};

const two = [livePod(), livePod({ pod_id: 'pod-2', title: 'Chess' })];
const title = () => screen.getByRole('heading', { level: 1 });
const page = () => screen.getByTestId('live-page');

describe('LiveRoleSheets', () => {
  it('opens a host’s one pod straight on the scanner, reading the counts again after a scan and on close', async () => {
    const onClose = vi.fn();
    const reload = vi.fn();
    renderLive(<LiveRoleSheets group={{ role: 'host', pods: [livePod()] }} onClose={onClose} reload={reload} />, [scanned]);

    const details = await screen.findByTestId('live-host-details');
    expect(screen.getByTestId('live-host-present')).toHaveTextContent('3 of 10 present');
    // What the host reads at the door sits under the camera.
    const camera = screen.getByTestId('ticket-scan-viewport');
    expect(camera.compareDocumentPosition(details) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    fireEvent.change(screen.getByLabelText(labels.pasteTicketCode), { target: { value: 'DUN-1' } });
    fireEvent.click(screen.getByTestId('ticket-scan-check-code'));
    await settle();
    await settle();
    expect(reload).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('ticket-scan-close'));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('lists a host’s several pods on a page before opening the scanner on one', async () => {
    renderLive(<LiveRoleSheets group={{ role: 'host', pods: two }} onClose={vi.fn()} reload={vi.fn()} />);

    expect(title()).toHaveTextContent('2 events running now');
    expect(page()).toHaveTextContent('You\'re hosting');
    fireEvent.click(screen.getByTestId('live-event-pod-2'));

    expect(await screen.findByTestId('ticket-scan-dialog')).toHaveTextContent('Chess');
  });

  it('opens a venue’s one pod on its own page, with support at the foot', () => {
    const onClose = vi.fn();
    const pod = livePod({ ends_at: '2026-08-30T14:00:00.000Z' });
    renderLive(<LiveRoleSheets group={{ role: 'venue', pods: [pod] }} onClose={onClose} reload={vi.fn()} />);

    expect(title()).toHaveTextContent('Sunday Badminton');
    expect(page()).toHaveTextContent(/Court 2 · ends /);
    expect(screen.getByTestId('live-event-detail')).toBeInTheDocument();
    expect(screen.getByTestId('live-support')).toHaveTextContent('Raise support ticket');

    fireEvent.click(screen.getByRole('button', { name: 'Home' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('goes from a club admin’s list to a pod and back', () => {
    // The second pod has no named space, so its page is headed by the venue.
    const pods = [two[0], { ...two[1], space_name: '' }];
    const view = renderLive(<LiveRoleSheets group={{ role: 'clubAdmin', pods }} onClose={vi.fn()} reload={vi.fn()} />);
    expect(title()).toHaveTextContent('2 events running now');
    expect(page()).toHaveTextContent('Your clubs');
    expect(screen.queryByTestId('live-support')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('live-event-pod-2'));
    expect(screen.getByTestId('live-event-detail')).toBeInTheDocument();
    // No end time on file: the line says when it started instead.
    expect(page()).not.toHaveTextContent('ends');
    expect(page()).toHaveTextContent(/Court House · \d/);

    fireEvent.click(screen.getByRole('button', { name: 'All events' }));
    expect(screen.getByTestId('live-event-list')).toBeInTheDocument();

    // The pod being read ends: the list takes its place, never another pod.
    fireEvent.click(screen.getByTestId('live-event-pod-2'));
    view.rerender(tree(<LiveRoleSheets group={{ role: 'clubAdmin', pods: [two[0]] }} onClose={vi.fn()} reload={vi.fn()} />));
    expect(screen.queryByTestId('live-event-detail')).not.toBeInTheDocument();
    expect(title()).toHaveTextContent('Live in your clubs');
    expect(page()).toHaveTextContent('Your clubs');
  });

  it('heads a venue’s list with the venue, and a lone leftover with the role', () => {
    const view = renderLive(<LiveRoleSheets group={{ role: 'venue', pods: two }} onClose={vi.fn()} reload={vi.fn()} />);
    expect(page()).toHaveTextContent('Court House');

    fireEvent.click(screen.getByTestId('live-event-pod-2'));
    const unnamed = [livePod({ venue_name: null })];
    view.rerender(tree(<LiveRoleSheets group={{ role: 'venue', pods: unnamed }} onClose={vi.fn()} reload={vi.fn()} />));

    expect(title()).toHaveTextContent('Live at your venue');
    expect(screen.getByTestId('live-event-list')).toBeInTheDocument();
  });

  it('opens a guest’s pod on the ticket sheet, naming the host', async () => {
    const onClose = vi.fn();
    const pod = livePod({ host: { name: 'Asha Rao' } });
    renderLive(<LiveRoleSheets group={{ role: 'ticket', pods: [pod] }} onClose={onClose} reload={vi.fn()} />, [
      ticketMock(ticket({ status: 'CHECKED_IN' })),
    ]);

    const sheet = screen.getByRole('dialog', { name: 'Sunday Badminton' });
    expect(sheet).toHaveTextContent('Court 2 · Court House · Host: Asha Rao');
    expect(await screen.findByTestId('live-ticket-checked-in')).toBeInTheDocument();
    expect(screen.getAllByTestId('live-support')).toHaveLength(1);

    fireEvent.click(screen.getByTestId('live-sheet-close'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('lists a guest’s several pods on the sheet, then opens the one picked', () => {
    renderLive(<LiveRoleSheets group={{ role: 'ticket', pods: two }} onClose={vi.fn()} reload={vi.fn()} />);

    expect(screen.getByRole('dialog', { name: 'Your ticket' })).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('live-event-pod-2'));

    const sheet = screen.getByRole('dialog', { name: 'Chess' });
    expect(sheet).not.toHaveTextContent('Host:');
    expect(screen.getByTestId('live-ticket')).toBeInTheDocument();
  });
});
