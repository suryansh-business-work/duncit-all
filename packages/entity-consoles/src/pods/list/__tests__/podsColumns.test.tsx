import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { formatDateTime } from '@duncit/app-settings';
import { buildPodsColumns, type PodsColumnDeps } from '../podsColumns';
import type { PodRow } from '../queries';

const makePod = (over: Partial<PodRow> = {}): PodRow => ({
  id: 'doc1',
  pod_id: 'DUN-POD-1',
  pod_title: 'Hackathon Night',
  club_id: 'club1',
  venue_id: null,
  location_id: 'loc1',
  pod_mode: 'PHYSICAL',
  meeting_platform: null,
  pod_images_and_videos: null,
  pod_hits: 42,
  pod_attendees: ['u1', 'u2'],
  pod_date_time: '2026-03-04T10:30:00.000Z',
  pod_type: 'NATIVE_PAID',
  pod_amount: 500,
  no_of_spots: 10,
  product_requests: null,
  product_cost_total: null,
  is_active: true,
  completed_at: null,
  created_at: '2026-01-02T08:00:00.000Z',
  ...over,
});

const makeDeps = (over: Partial<PodsColumnDeps> = {}): PodsColumnDeps => ({
  showProducts: false,
  clubName: (id) => `Club<${id}>`,
  clubLocation: () => '',
  venueName: (id) => `Venue<${id}>`,
  locName: (id) => `Loc<${id}>`,
  onEdit: vi.fn(),
  onQuickEdit: vi.fn(),
  onDelete: vi.fn(),
  onComplete: vi.fn(),
  onMonitor: vi.fn(),
  t: (key: string) => key,
  ...over,
});

const columnBy = (field: string, deps: Partial<PodsColumnDeps> = {}) => {
  const col = buildPodsColumns(makeDeps(deps)).find((c) => c.field === field);
  if (!col) throw new Error(`column ${field} not built`);
  return col;
};

/** A column's filter contract under the typed-column API: its type, plus the options an enum carries. */
const filterOf = (field: string) => {
  const col = columnBy(field);
  return 'options' in col ? { type: col.type, options: col.options } : { type: col.type };
};

const valueOf = (field: string, pod: PodRow, deps: Partial<PodsColumnDeps> = {}) =>
  columnBy(field, deps).valueGetter?.(pod);

const renderCell = (field: string, pod: PodRow, deps: Partial<PodsColumnDeps> = {}) => {
  const col = columnBy(field, deps);
  if (!col.cellRenderer) throw new Error(`column ${field} has no cellRenderer`);
  return render(<>{col.cellRenderer(pod)}</>);
};

describe('buildPodsColumns / place', () => {
  it("names a pod at the host's own venue by what the host entered, not by its city", () => {
    expect(valueOf('place', makePod({ host_venue: { name: 'The Terrace Room' } }))).toBe('The Terrace Room');
    expect(valueOf('place', makePod())).toBe('Loc<loc1>');
  });
});

describe('buildPodsColumns / column set', () => {
  it('builds the default column set in order, without the products column', () => {
    const fields = buildPodsColumns(makeDeps()).map((c) => c.field);
    expect(fields).toEqual([
      'cover',
      'pod_title',
      'club_id',
      'place',
      'pod_date_time',
      'pod_mode',
      'pod_type',
      'pod_amount',
      'no_of_spots',
      'attendance',
      'pod_hits',
      'is_active',
      'is_hidden',
      'completed_at',
      'created_at',
      'ai_monitor',
      'actions',
    ]);
  });

  it('labels every visible header with its translation key', () => {
    const headers = Object.fromEntries(buildPodsColumns(makeDeps()).map((c) => [c.field, c.headerName]));
    expect(headers).toMatchObject({
      cover: 'admin.pods.colCover',
      pod_title: 'shell.common.title',
      club_id: 'admin.pods.colClub',
      place: 'admin.pods.colVenue',
      pod_date_time: 'admin.pods.colDateTime',
      pod_mode: 'shell.common.type',
      pod_type: 'admin.pods.colPodType',
      pod_amount: 'admin.pods.colAmount',
      no_of_spots: 'admin.pods.colSpots',
      attendance: 'admin.pods.colAttendance',
      pod_hits: 'admin.pods.colHits',
      is_active: 'shell.common.status',
      actions: 'shell.common.actions',
    });
  });

  it('inserts Products between Amount and Spots when the products flag is on', () => {
    const fields = buildPodsColumns(makeDeps({ showProducts: true })).map((c) => c.field);
    expect(fields[7]).toBe('pod_amount');
    expect(fields[8]).toBe('products');
    expect(fields[9]).toBe('no_of_spots');
    expect(fields).toHaveLength(18);
  });

  it('hides the audit-only columns by default', () => {
    const hidden = buildPodsColumns(makeDeps())
      .filter((c) => c.hide)
      .map((c) => c.field);
    expect(hidden).toEqual(['pod_type', 'completed_at', 'created_at']);
  });

  it('offers the pod mode and pod type filter options the API accepts', () => {
    expect(filterOf('pod_mode')).toEqual({
      type: 'enum',
      options: [
        { value: 'PHYSICAL', label: 'podForm.podMode.physical' },
        { value: 'VIRTUAL', label: 'podForm.podMode.virtual' },
      ],
    });
    expect(filterOf('pod_type')).toEqual({
      type: 'enum',
      options: [
        { value: 'NATIVE_FREE', label: 'NATIVE FREE' },
        { value: 'NATIVE_PAID', label: 'NATIVE PAID' },
        { value: 'NATIVE_PAID_PREMIUM', label: 'NATIVE PAID PREMIUM' },
        { value: 'NON_NATIVE_FREE', label: 'NON NATIVE FREE' },
        { value: 'NON_NATIVE_PAID', label: 'NON NATIVE PAID' },
      ],
    });
  });
});

describe('buildPodsColumns / value getters', () => {
  it('sorts Title by the title text and Hits by the raw number', () => {
    expect(valueOf('pod_title', makePod({ pod_title: 'Zumba Social' }))).toBe('Zumba Social');
    expect(valueOf('pod_hits', makePod({ pod_hits: 137 }))).toBe(137);
  });

  it('resolves the club name through the injected lookup', () => {
    expect(valueOf('club_id', makePod({ club_id: 'club9' }))).toBe('Club<club9>');
  });

  it('shows the meeting platform for virtual pods', () => {
    expect(valueOf('place', makePod({ pod_mode: 'VIRTUAL', meeting_platform: 'Zoom' }))).toBe('Zoom');
  });

  it('falls back to "Virtual" when a virtual pod has no platform', () => {
    expect(valueOf('place', makePod({ pod_mode: 'VIRTUAL', meeting_platform: null }))).toBe('Virtual');
  });

  it('prefers the venue name over the location for physical pods', () => {
    expect(valueOf('place', makePod({ venue_id: 'v3', location_id: 'loc1' }))).toBe('Venue<v3>');
  });

  it('falls back to the location name when a physical pod has no venue', () => {
    expect(valueOf('place', makePod({ venue_id: null, location_id: 'loc7' }))).toBe('Loc<loc7>');
    expect(valueOf('place', makePod({ venue_id: null, location_id: null }))).toBe('Loc<>');
  });

  it('names the external venue of a pod that books none on Duncit', () => {
    const pod = makePod({ venue_id: null, location_id: 'loc1', host_venue: { name: 'Chai Courtyard' } } as never);
    expect(valueOf('place', pod)).toBe('Chai Courtyard');
  });

  it('formats the pod date and dashes an empty one', () => {
    const iso = '2026-03-04T10:30:00.000Z';
    expect(valueOf('pod_date_time', makePod({ pod_date_time: iso }))).toBe(formatDateTime(iso));
    expect(valueOf('pod_date_time', makePod({ pod_date_time: null }))).toBe('—');
    expect(valueOf('completed_at', makePod({ completed_at: iso }))).toBe(formatDateTime(iso));
    expect(valueOf('created_at', makePod({ created_at: null }))).toBe('—');
  });

  it('joins mode and pod type for the searchable Type value', () => {
    expect(valueOf('pod_mode', makePod({ pod_mode: 'VIRTUAL', pod_type: 'NON_NATIVE_FREE' }))).toBe(
      'Virtual · NON NATIVE FREE',
    );
    expect(valueOf('pod_type', makePod({ pod_type: 'NATIVE_PAID_PREMIUM' }))).toBe('NATIVE PAID PREMIUM');
  });

  it('prints the amount with a currency prefix and "Free" at zero', () => {
    expect(valueOf('pod_amount', makePod({ pod_amount: 500 }))).toBe('₹500');
    expect(valueOf('pod_amount', makePod({ pod_amount: 0 }))).toBe('Free');
  });

  it('counts attendees against the capacity, dropping the cap when unlimited', () => {
    expect(valueOf('no_of_spots', makePod({ pod_attendees: ['a', 'b'], no_of_spots: 10 }))).toBe('2 / 10');
    expect(valueOf('no_of_spots', makePod({ pod_attendees: null, no_of_spots: null }))).toBe('0');
  });

  it('derives the status value with completed winning over active', () => {
    expect(valueOf('is_active', makePod({ completed_at: '2026-03-05T00:00:00.000Z', is_active: true }))).toBe(
      'Completed',
    );
    expect(valueOf('is_active', makePod({ is_active: true }))).toBe('Active');
    expect(valueOf('is_active', makePod({ is_active: false }))).toBe('Draft');
  });

  it('summarises the product requests with their total cost', () => {
    const pod = makePod({
      product_requests: [
        { product_id: 'p1', product_name: 'Pizza', quantity: 2 },
        { product_id: 'p2', product_name: 'Cola', quantity: 5 },
      ],
      product_cost_total: 1200,
    });
    expect(valueOf('products', pod, { showProducts: true })).toBe('Pizza: 2, Cola: 5 · ₹1200');
    expect(valueOf('products', makePod({ product_requests: [] }), { showProducts: true })).toBe('—');
  });
});

describe('buildPodsColumns / cell renderers', () => {
  it('plays a video cover when the first media item is a video', () => {
    const { container } = renderCell(
      'cover',
      makePod({ pod_images_and_videos: [{ url: 'https://cdn.test/clip.mp4', type: 'VIDEO' }] }),
    );
    expect(container.querySelector('video')).toHaveAttribute('src', 'https://cdn.test/clip.mp4');
  });

  it('shows the image cover when the first media item is an image', () => {
    const { container } = renderCell(
      'cover',
      makePod({ pod_images_and_videos: [{ url: 'https://cdn.test/a.jpg', type: 'IMAGE' }] }),
    );
    // The cover is decorative (alt=""), so it has no img role — the title cell names the pod.
    expect(container.querySelector('img')).toHaveAttribute('src', 'https://cdn.test/a.jpg');
  });

  it('falls back to the first letter of the title when there is no media', () => {
    const { container } = renderCell('cover', makePod({ pod_images_and_videos: null, pod_title: 'Zumba' }));
    expect(container.querySelector('video')).toBeNull();
    expect(screen.getByText('Z')).toBeInTheDocument();
  });

  it('stacks the pod title above its human pod id', () => {
    renderCell('pod_title', makePod({ pod_title: 'Hackathon Night', pod_id: 'DUN-POD-77' }));
    expect(screen.getByText('Hackathon Night')).toBeInTheDocument();
    expect(screen.getByText('DUN-POD-77')).toBeInTheDocument();
  });

  it('renders a mode chip and a de-underscored pod type chip', () => {
    renderCell('pod_mode', makePod({ pod_mode: 'VIRTUAL', pod_type: 'NATIVE_PAID_PREMIUM' }));
    expect(screen.getByText('Virtual')).toBeInTheDocument();
    expect(screen.getByText('NATIVE PAID PREMIUM')).toBeInTheDocument();
  });

  it('renders the mode chip for a physical pod too', () => {
    renderCell('pod_mode', makePod({ pod_mode: 'PHYSICAL', pod_type: 'NON_NATIVE_FREE' }));
    expect(screen.getByText('Physical')).toBeInTheDocument();
    expect(screen.getByText('NON NATIVE FREE')).toBeInTheDocument();
  });

  it('greys the pod type chip for free pods and colours it for paid ones', () => {
    const free = renderCell('pod_mode', makePod({ pod_type: 'NATIVE_FREE' }));
    expect(free.getByText('NATIVE FREE').parentElement).toHaveClass('MuiChip-colorDefault');
    free.unmount();

    const paid = renderCell('pod_mode', makePod({ pod_type: 'NATIVE_PAID' }));
    expect(paid.getByText('NATIVE PAID').parentElement).toHaveClass('MuiChip-colorPrimary');
  });

  it('renders the hit counter as the button that opens who viewed the pod', () => {
    renderCell('pod_hits', makePod({ pod_hits: 137 }));
    expect(screen.getByTestId('pod-views-open-doc1')).toHaveTextContent('137');
  });

  it('shows a pod nobody opened as a plain 0, with nothing to open', () => {
    renderCell('pod_hits', makePod({ pod_hits: 0 }));
    expect(screen.getByText('0')).toBeInTheDocument();
    expect(screen.queryByTestId('pod-views-open-doc1')).not.toBeInTheDocument();
  });

  it('renders Completed / Active / Draft status chips', () => {
    const completed = renderCell('is_active', makePod({ completed_at: '2026-03-05T00:00:00.000Z' }));
    expect(completed.getByText('admin.podsDashboard.completed')).toBeInTheDocument();
    completed.unmount();

    const active = renderCell('is_active', makePod({ is_active: true }));
    expect(active.getByText('admin.profile.active')).toBeInTheDocument();
    active.unmount();

    const draft = renderCell('is_active', makePod({ is_active: false }));
    expect(draft.getByText('admin.pods.draft')).toBeInTheDocument();
  });

  it('pluralises the product summary and dashes an empty basket', () => {
    const one = renderCell(
      'products',
      makePod({ product_requests: [{ product_id: 'p1', product_name: 'Pizza', quantity: 2 }], product_cost_total: 300 }),
      { showProducts: true },
    );
    expect(one.getByText('1 product · ₹300')).toBeInTheDocument();
    one.unmount();

    const many = renderCell(
      'products',
      makePod({
        product_requests: [
          { product_id: 'p1', product_name: 'Pizza', quantity: 2 },
          { product_id: 'p2', product_name: 'Cola', quantity: 5 },
        ],
        product_cost_total: 900,
      }),
      { showProducts: true },
    );
    expect(many.getByText('2 products · ₹900')).toBeInTheDocument();
    many.unmount();

    const none = renderCell('products', makePod({ product_requests: [] }), { showProducts: true });
    expect(none.container).toHaveTextContent('—');
    none.unmount();

    const missing = renderCell('products', makePod({ product_requests: null }), { showProducts: true });
    expect(missing.container).toHaveTextContent('—');
    expect(valueOf('products', makePod({ product_requests: null }), { showProducts: true })).toBe('—');
  });

  it('defaults a missing product cost total to zero', () => {
    renderCell(
      'products',
      makePod({ product_requests: [{ product_id: 'p1', product_name: 'Pizza', quantity: 1 }], product_cost_total: null }),
      { showProducts: true },
    );
    expect(screen.getByText('1 product · ₹0')).toBeInTheDocument();
  });

  it('hands the row to the matching action callback', () => {
    const deps = {
      onEdit: vi.fn(),
      onQuickEdit: vi.fn(),
      onDelete: vi.fn(),
      onComplete: vi.fn(),
    };
    const pod = makePod({ id: 'doc-42' });
    const { container } = renderCell('actions', pod, deps);
    const buttons = within(container).getAllByRole('button');

    fireEvent.click(buttons[0]);
    fireEvent.click(buttons[1]);
    fireEvent.click(buttons[2]);
    fireEvent.click(buttons[3]);

    expect(deps.onComplete).toHaveBeenCalledWith(pod);
    expect(deps.onQuickEdit).toHaveBeenCalledWith(pod);
    expect(deps.onEdit).toHaveBeenCalledWith(pod);
    expect(deps.onDelete).toHaveBeenCalledWith(pod);
  });

  it('shows the pod\'s club with where it runs, and exports the joined text', () => {
    const deps = { clubLocation: () => 'Gomti Nagar, Lucknow' };
    const pod = makePod();
    const { container } = renderCell('club_id', pod, deps);
    expect(container).toHaveTextContent('Club<club1> | Gomti Nagar, Lucknow');
    expect(valueOf('club_id', pod, deps)).toBe('Club<club1> | Gomti Nagar, Lucknow');
    // No location known: just the name, in the cell and in the export.
    expect(valueOf('club_id', pod)).toBe('Club<club1>');
    expect(renderCell('club_id', pod).container).toHaveTextContent(/^Club<club1>$/);
  });

  it('flags a short pod in the Spots cell using the server\'s minimum people', () => {
    const short = makePod({ seats_taken: 1, pod_attendees: ['u1'], min_people: 4, min_people_source: 'VENUE' });
    renderCell('no_of_spots', short);
    expect(screen.getByTestId('pods-below-min-pax-doc1')).toBeInTheDocument();
    const enough = makePod({ id: 'doc2', seats_taken: 4, min_people: 4 });
    renderCell('no_of_spots', enough);
    expect(screen.queryByTestId('pods-below-min-pax-doc2')).not.toBeInTheDocument();
  });

  it('prints scanned over booked seats, and nothing before any seat was booked', () => {
    const scanned = makePod({ attendance: { attended_seats: 3, booked_seats: 5, recorded: true } });
    expect(valueOf('attendance', scanned)).toBe('3/5');
    expect(valueOf('attendance', makePod({ attendance: null }))).toBe('');
    expect(
      valueOf('attendance', makePod({ attendance: { attended_seats: 0, booked_seats: 0, recorded: false } })),
    ).toBe('');
  });

  it('shows the attendance chip with the scanned count', () => {
    const { container } = renderCell(
      'attendance',
      makePod({ attendance: { attended_seats: 5, booked_seats: 5, recorded: true } }),
    );
    expect(container).toHaveTextContent('5');
  });

  it('reports visibility as its own column, from the pod\'s own flag or its club\'s', () => {
    const t = (key: string) => key;
    expect(valueOf('is_hidden', makePod({ is_hidden: true }))).toBe(
      t('directory.visibility.hiddenChip'),
    );
    expect(valueOf('is_hidden', makePod({ hidden_by_club: true }))).toBe(
      t('directory.visibility.hiddenWithClubChip'),
    );
    expect(valueOf('is_hidden', makePod())).toBe(t('directory.visibility.visible'));

    renderCell('is_hidden', makePod({ is_hidden: true }));
    expect(screen.getByText('Hidden')).toBeInTheDocument();
  });

  it('keys the AI monitoring column on the title and opens the monitor for that pod', () => {
    const onMonitor = vi.fn();
    const pod = makePod({ pod_title: 'Renamed pod' });
    const { container } = renderCell('ai_monitor', pod, { onMonitor });
    expect(valueOf('ai_monitor', pod)).toBe('Renamed pod');

    fireEvent.click(within(container).getByRole('button'));
    expect(onMonitor).toHaveBeenCalledWith(pod);
  });

  it('offers the Hide / Show action only when the page supplied a handler', () => {
    const onToggleHidden = vi.fn();
    const pod = makePod({ is_hidden: false });

    const withHandler = renderCell('actions', pod, { onToggleHidden });
    fireEvent.click(within(withHandler.container).getByRole('button', { name: 'Hide' }));
    expect(onToggleHidden).toHaveBeenCalledWith(pod);
    withHandler.unmount();

    const without = renderCell('actions', pod);
    expect(
      within(without.container).queryByRole('button', { name: 'Hide' }),
    ).not.toBeInTheDocument();
  });
});

describe('buildPodsColumns / status chips', () => {
  const statusText = (pod: PodRow) => {
    const { container } = renderCell('is_active', pod);
    return container.textContent;
  };

  it('names every state the pod can be in, most final first', () => {
    expect(statusText(makePod({ is_deleted: true }))).toBe('admin.eventTickets.cancelled');
    expect(
      statusText(makePod({ cancellation_risk: { at_risk: true, shortfall: 100 }, is_active: true })),
    ).toBe('admin.pods.cancellationRisk');
    expect(statusText(makePod({ venue_approval_status: 'PENDING' }))).toBe('admin.podsDashboard.awaitingVenue');
    expect(statusText(makePod({ venue_approval_status: 'PENDING', host_venue: { name: 'The Terrace Room' } }))).toBe(
      'admin.podsDashboard.awaitingVenueReview',
    );
    expect(statusText(makePod({ venue_approval_status: 'DECLINED' }))).toBe('admin.pods.venueRejected');
    expect(statusText(makePod({ is_active: false }))).toBe('admin.pods.draft');
  });

  it('looks up an empty location when a physical pod has neither venue nor location', () => {
    const seen: string[] = [];
    const value = valueOf('place', makePod({ venue_id: null, location_id: null }), {
      locName: (id) => {
        seen.push(id);
        return '—';
      },
    });
    expect(value).toBe('—');
    expect(seen).toEqual(['']);
  });
});
