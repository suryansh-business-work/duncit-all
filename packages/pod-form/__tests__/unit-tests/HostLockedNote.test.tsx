/**
 * The warning under every field a pod's host cannot change on their own live
 * pod, shown to the staff and club admins who can. A host edits a live pod
 * through `hostUpdatePod` — title, description, media, reel, spots (upwards)
 * and the Smart Incentive — so everything else carries the note, and the
 * schedule and the spots carry their own wording.
 */
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import HostLockedNote from '../../src/components/HostLockedNote';
import PodSections from '../../src/PodSections';
import { Harness, makeConfig, makeData } from './helpers';
import type { PodFormConfig, PodFormValues } from '../../src/types';

vi.mock('@mui/x-date-pickers/DateTimePicker', () => ({
  DateTimePicker: ({ label }: { label: string }) => <span>picker:{label}</span>,
}));
vi.mock('@apollo/client', () => ({ gql: (s: TemplateStringsArray) => s.join('') }));
vi.mock('@apollo/client/react', () => ({
  useQuery: () => ({ data: { venueAvailableSlots: [] }, loading: false, error: undefined }),
}));

const LOCKED = 'Hosts can’t change this themselves. Your change goes live for the host and every guest as soon as you save.';
const SCHEDULE =
  'Hosts can’t move the date, time or place themselves: they ask through a change request. Saving a change here moves the pod, and every booked guest is told.';
const SPOTS =
  'Hosts can only raise the spots, never lower them or go past the space’s capacity. Lowering them is a change only you can make.';

const mountNote = (config: Partial<PodFormConfig>, values: Partial<PodFormValues>, kind?: 'locked' | 'schedule' | 'spotsUpOnly') =>
  render(
    <Harness data={makeData({ config: makeConfig(config) })} defaultValues={values}>
      <HostLockedNote kind={kind} />
    </Harness>,
  );

describe('HostLockedNote', () => {
  it.each([
    [undefined, 'locked', LOCKED],
    ['schedule', 'schedule', SCHEDULE],
    ['spotsUpOnly', 'spotsUpOnly', SPOTS],
  ] as const)('says why a host cannot change it (%s)', (kind, testId, text) => {
    mountNote({ showHostLockedNotes: true }, { pod_id: 'DUN-POD-1' }, kind);
    const note = screen.getByTestId(`pod-form-host-locked-${testId}`);
    expect(note).toHaveTextContent(text);
    expect(note).toHaveAttribute('role', 'note');
  });

  it('stays out of a new pod — nobody has a host’s view of it yet', () => {
    mountNote({ showHostLockedNotes: true }, { pod_id: '' });
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
  });

  it('stays out of an editor that does not ask for it (the host’s own editor)', () => {
    mountNote({}, { pod_id: 'DUN-POD-1' });
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
  });
});

describe('PodSections with host-locked notes', () => {
  const renderAll = async (config: Partial<PodFormConfig>, values: Partial<PodFormValues>) => {
    render(
      <Harness data={makeData({ config: makeConfig({ showHostLockedNotes: true, ...config }) })} defaultValues={{ pod_id: 'DUN-POD-1', ...values }}>
        <PodSections />
      </Harness>,
    );
    await userEvent.setup().click(screen.getByRole('button', { name: 'Expand all sections' }));
  };

  it('marks a paid physical pod’s schedule, place, price, spots and the staff-only fields', async () => {
    await renderAll({ showHosts: true, showPlaceCharges: true, showProducts: true }, { pod_mode: 'PHYSICAL', pod_type: 'NATIVE_PAID' });

    // Mode, venue and the date row — the moves a host must request. (The venue
    // offer's own note joins them once a venue is picked.)
    expect(screen.getAllByTestId('pod-form-host-locked-schedule')).toHaveLength(3);
    expect(screen.getAllByTestId('pod-form-host-locked-spotsUpOnly')).toHaveLength(1);
    // Club, hosts, hashtags, about, offers, perks, products, type, price, terms, place charges.
    expect(screen.getAllByTestId('pod-form-host-locked-locked')).toHaveLength(11);
  });

  it('drops the price note for a free pod and the hosts and charges notes where those fields are hidden', async () => {
    await renderAll({}, { pod_mode: 'PHYSICAL', pod_type: 'NATIVE_FREE' });

    // Club, hashtags, about, offers, perks and the type row: no price or terms on a free pod.
    expect(screen.getAllByTestId('pod-form-host-locked-locked')).toHaveLength(6);
    expect(screen.getAllByTestId('pod-form-host-locked-spotsUpOnly')).toHaveLength(1);
  });

  it('marks a virtual pod’s meeting dates and notes', async () => {
    await renderAll({}, { pod_mode: 'VIRTUAL', pod_type: 'NATIVE_FREE' });

    // Mode toggle and the meeting dates.
    expect(screen.getAllByTestId('pod-form-host-locked-schedule')).toHaveLength(2);
    expect(screen.getByText('2. Meeting Details')).toBeInTheDocument();
  });
});
