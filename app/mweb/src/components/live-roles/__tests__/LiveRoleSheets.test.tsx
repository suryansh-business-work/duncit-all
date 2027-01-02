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

describe('LiveRoleSheets', () => {
  it('opens a host’s one pod straight on the scanner, reading the counts again after a scan and on close', async () => {
    const onClose = vi.fn();
    const reload = vi.fn();
    renderLive(<LiveRoleSheets group={{ role: 'host', pods: [livePod()] }} onClose={onClose} reload={reload} />, [scanned]);

    expect(await screen.findByTestId('live-host-present')).toHaveTextContent('3 of 10 present');
    expect(screen.getByTestId('ticket-scan-viewport')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(labels.pasteTicketCode), { target: { value: 'DUN-1' } });
    fireEvent.click(screen.getByTestId('ticket-scan-check-code'));
    await settle();
    await settle();
    expect(reload).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('ticket-scan-close'));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('lists a host’s several pods before opening the scanner on one', async () => {
    renderLive(<LiveRoleSheets group={{ role: 'host', pods: two }} onClose={vi.fn()} reload={vi.fn()} />);

    fireEvent.click(screen.getByTestId('live-event-pod-2'));

    expect(await screen.findByTestId('ticket-scan-dialog')).toHaveTextContent('Chess');
  });

  it('opens a venue’s one pod on its detail, with support at the foot', () => {
    const onClose = vi.fn();
    renderLive(<LiveRoleSheets group={{ role: 'venue', pods: [livePod()] }} onClose={onClose} reload={vi.fn()} />);

    expect(screen.getByTestId('live-sheet')).toHaveTextContent('Sunday Badminton');
    expect(screen.getByTestId('live-event-detail')).toBeInTheDocument();
    expect(screen.getByTestId('live-support')).toBeInTheDocument();
    expect(screen.queryByTestId('live-back')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('live-sheet-close'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('goes from a club admin’s list to a pod and back', () => {
    const view = renderLive(<LiveRoleSheets group={{ role: 'clubAdmin', pods: two }} onClose={vi.fn()} reload={vi.fn()} />);
    expect(screen.getByTestId('live-event-list')).toBeInTheDocument();
    expect(screen.queryByTestId('live-support')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('live-event-pod-2'));
    expect(screen.getByTestId('live-event-detail')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('live-back'));
    expect(screen.getByTestId('live-event-list')).toBeInTheDocument();

    // The pod being read ends: the list takes its place, never another pod.
    fireEvent.click(screen.getByTestId('live-event-pod-2'));
    view.rerender(tree(<LiveRoleSheets group={{ role: 'clubAdmin', pods: [two[0]] }} onClose={vi.fn()} reload={vi.fn()} />));
    expect(screen.queryByTestId('live-event-detail')).not.toBeInTheDocument();
    expect(screen.getByTestId('live-event-list')).toBeInTheDocument();
  });

  it('opens a guest’s pod on the ticket, with no staff footer', async () => {
    renderLive(<LiveRoleSheets group={{ role: 'ticket', pods: [livePod()] }} onClose={vi.fn()} reload={vi.fn()} />, [
      ticketMock(ticket({ status: 'CHECKED_IN' })),
    ]);

    expect(await screen.findByTestId('live-ticket-checked-in')).toBeInTheDocument();
    expect(screen.getAllByTestId('live-support')).toHaveLength(1);
  });
});
