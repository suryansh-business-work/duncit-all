import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import PodAttendeesSection, {
  buildAttendeePeople,
  buildSpotFillRows,
  type SpotFill,
} from '../PodAttendeesSection';

const attendees = [
  { user_id: 'h1', full_name: 'Alice Host', profile_photo: 'https://img/a.jpg' },
  { user_id: 'g1', full_name: 'Bob Guest', profile_photo: null },
  { user_id: 'g2', full_name: null, profile_photo: null },
];

const spotFill = (over: Partial<SpotFill> = {}): SpotFill => ({
  backout_no: 'DUN-BKO-000001',
  backed_out_user_id: 'out1',
  backed_out_user_name: 'Asha Rao',
  backed_out_profile_photo: 'https://img/asha.jpg',
  replacement_user_id: 'new1',
  replacement_user_name: 'Bela Jain',
  ...over,
});

function setup(props: Partial<Parameters<typeof PodAttendeesSection>[0]> = {}) {
  return render(
    <MemoryRouter>
      <PodAttendeesSection
        attendees={attendees}
        attendeeIds={['g1', 'h1', 'g2']}
        hostIds={['h1']}
        {...props}
      />
    </MemoryRouter>,
  );
}

describe('buildAttendeePeople', () => {
  it('orders hosts first and flags them, resolving names/photos', () => {
    const people = buildAttendeePeople(attendees, ['g1', 'h1', 'g2'], ['h1']);
    expect(people.map((p) => p.user_id)).toEqual(['h1', 'g1', 'g2']);
    expect(people[0].is_host).toBe(true);
    expect(people[1].is_host).toBe(false);
    expect(people[0].full_name).toBe('Alice Host');
    expect(people[0].profile_photo).toBe('https://img/a.jpg');
  });

  it('handles missing attendee data and null attendeeIds', () => {
    const people = buildAttendeePeople([], ['x'], []);
    expect(people[0].full_name).toBeNull();
    expect(people[0].profile_photo).toBeNull();
    // null attendeeIds path
    expect(buildAttendeePeople([], null as unknown as string[], [])).toEqual([]);
  });
});

describe('buildSpotFillRows', () => {
  const t = (key: string, options?: { vars?: Record<string, string | number> }) =>
    options?.vars?.name === undefined ? key : `${key}:${options.vars.name}`;

  it('resolves display rows once, with copy fallbacks for legacy fills', () => {
    expect(buildSpotFillRows([spotFill()], t)).toEqual([
      {
        key: 'DUN-BKO-000001',
        old_user_id: 'out1',
        old_name: 'Asha Rao',
        old_photo: 'https://img/asha.jpg',
        filled_by_label: 'mweb.podDetails.spotFilledBy:Bela Jain',
      },
    ]);
    const legacy = buildSpotFillRows(
      [
        spotFill({
          backed_out_user_name: null,
          backed_out_profile_photo: null,
          replacement_user_id: null,
          replacement_user_name: null,
        }),
      ],
      t,
    );
    expect(legacy[0]).toMatchObject({
      old_name: 'mweb.podDetails.formerAttendee',
      old_photo: null,
      filled_by_label: 'mweb.podDetails.spotFilledBy:mweb.podDetails.newAttendee',
    });
    expect(buildSpotFillRows(undefined as unknown as SpotFill[], t)).toEqual([]);
  });
});

describe('PodAttendeesSection', () => {
  it('opens on the faces, and leaves the counting to the line above it', () => {
    setup();
    expect(screen.getByText('View all')).toBeInTheDocument();
    expect(screen.queryByText(/going|joined/)).not.toBeInTheDocument();
  });

  it('never invites a reader to join an expired pod nobody joined', () => {
    setup({ attendeeIds: [], hostIds: [], attendees: [], expired: true });
    expect(screen.getByText('Nobody joined this pod.')).toBeInTheDocument();
    expect(screen.queryByText('Be the first to join!')).not.toBeInTheDocument();
  });

  it('shows the empty prompt when there are no attendees', () => {
    setup({ attendeeIds: [], hostIds: [], attendees: [] });
    expect(screen.getByText('Be the first to join!')).toBeInTheDocument();
    expect(screen.queryByText('View all')).not.toBeInTheDocument();
  });

  it('opens the attendees dialog and navigates to a profile on click', async () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'View all attendees' }));

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Attendees (3)')).toBeInTheDocument();
    // Host chip + first-letter fallback avatar for the null-name guest
    expect(within(dialog).getByText('Host')).toBeInTheDocument();
    expect(within(dialog).getByText('Alice Host')).toBeInTheDocument();

    // tap-through to a profile closes the dialog
    fireEvent.click(within(dialog).getByText('Alice Host'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('closes the dialog via the close button', async () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'View all attendees' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close attendees' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  // Every circle in the fan: the faces and the "+N" bubble.
  const circles = () =>
    screen.getByTestId('attendees-avatar-group').querySelectorAll('.MuiAvatar-root').length;
  const crowd = Array.from({ length: 10 }, (_, i) => `p${i}`);
  const bubble = () => within(screen.getByTestId('attendees-avatar-group')).queryByText(/^\+\d+$/);

  it('counts the seats beyond the faces in the "+N" bubble', () => {
    setup({ seatsTaken: 5 });
    expect(bubble()).toHaveTextContent('+2');
  });

  it('fans out eight faces at most, and counts the rest', () => {
    setup({ attendeeIds: crowd, hostIds: [], attendees: [] });
    expect(bubble()).toHaveTextContent('+2');
    // Eight faces and the bubble.
    expect(circles()).toBe(9);
  });

  it('never lets a stale seat count hide a face', () => {
    setup({ seatsTaken: 1 });
    expect(bubble()).not.toBeInTheDocument();
    expect(circles()).toBe(3);
  });

  it('strikes through a replaced attendee and names the filler, in line and in the dialog', () => {
    setup({ spotFills: [spotFill()] });
    // Caption line under the avatar group.
    expect(screen.getByText('Asha Rao')).toBeInTheDocument();
    expect(screen.getByText(/Spot filled by Bela Jain/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'View all attendees' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Spot filled')).toBeInTheDocument();
    expect(within(dialog).getByText('Asha Rao')).toBeInTheDocument();
    expect(within(dialog).getByText('Spot filled by Bela Jain')).toBeInTheDocument();
  });
});
