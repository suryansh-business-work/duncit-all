import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { ConfirmProvider } from '@duncit/dialogs';

import CreatePodPage from '../index';
import { CREATE_POD_OPTIONS, MODERATE_POD_CONTENT, MY_POD_DRAFT, SAVE_POD_DRAFT } from '../queries';
import { fallbackT } from '../../../i18n/fallback';

const h = vi.hoisted(() => ({
  options: { data: undefined as unknown, loading: false, error: undefined as unknown },
  draft: { data: undefined as unknown, loading: false },
  save: vi.fn(),
  moderate: vi.fn(),
  hostAgain: { prefill: null as unknown, loading: false, failed: false },
  partner: { values: {} as object, pinnedVenueId: null as string | null, loading: false, error: null as string | null },
  stepper: undefined as undefined | Record<string, any>,
  publish: vi.fn(),
  locationId: 'loc1',
  navigate: vi.fn(),
  gate: { fresh: undefined as boolean | undefined, category: null as string | null },
}));

vi.mock('react-router', async (orig) => ({ ...(await orig<object>()), useNavigate: () => h.navigate }));
vi.mock('@apollo/client/react', async (orig) => ({
  ...(await orig<object>()),
  useQuery: (doc: unknown) => (doc === CREATE_POD_OPTIONS ? h.options : h.draft),
  useMutation: (doc: unknown) => [doc === SAVE_POD_DRAFT ? h.save : h.moderate, { loading: false }],
}));
vi.mock('../create-pod', async (orig) => ({
  ...(await orig<object>()),
  CreatePodStepper: (p: Record<string, any>) => {
    h.stepper = p;
    return <div data-testid="stepper" />;
  },
}));
vi.mock('../useHostAgainPrefill', () => ({ useHostAgainPrefill: () => h.hostAgain }));
vi.mock('../usePartnerRequestPrefill', () => ({ usePartnerRequestPrefill: () => h.partner }));
vi.mock('../useCreatePodPublish', () => ({ useCreatePodPublish: () => h.publish }));
vi.mock('../../../app/AppLocationContext', () => ({ useAppLocation: () => ({ locationId: h.locationId }) }));
// The Start screen gate: records whether the pod is fresh and opens the stepper with the category it is set to.
vi.mock('../start/CreatePodStartGate', () => ({
  default: (p: { fresh: boolean; children: (category: string | null) => React.ReactNode }) => {
    h.gate.fresh = p.fresh;
    return p.children(h.gate.category);
  },
}));
vi.mock('../HostAgainNotice', () => ({
  default: (p: { otherCityName: string | null; prefill: { source_title: string } }) => (
    <div data-testid="host-again" data-city={p.otherCityName ?? ''} data-title={p.prefill.source_title} />
  ),
}));

const hostOptions = (over: Record<string, unknown> = {}) => ({
  me: { user_id: 'u1', roles: ['HOST'] },
  clubs: [{ id: 'c1' }],
  locations: [{ id: 'loc1', location_name: 'Pune', city: 'Pune' }, { id: 'loc2', location_name: 'Goa', city: 'Goa' }],
  publicVenues: [{ id: 'v1' }],
  myHost: { status: 'APPROVED', is_active: true, host_categories: [] },
  subCategories: [],
  availablePodProducts: [],
  ...over,
});

const DRAFT_ID = 'bbbbbbbbbbbbbbbbbbbbbbbb';

const page = (entry = `/create-pod/${DRAFT_ID}`) =>
  render(
    <ConfirmProvider>
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route path="/create-pod/:draftId" element={<CreatePodPage />} />
        </Routes>
      </MemoryRouter>
    </ConfirmProvider>
  );

beforeEach(() => {
  vi.clearAllMocks();
  h.options = { data: hostOptions(), loading: false, error: undefined };
  h.draft = { data: undefined, loading: false };
  h.hostAgain = { prefill: null, loading: false, failed: false };
  h.partner = { values: {}, pinnedVenueId: null, loading: false, error: null };
  h.locationId = 'loc1';
  h.stepper = undefined;
  h.gate = { fresh: undefined, category: null };
});

describe('CreatePodPage Host Again', () => {
  const prefill = (payloadLocation: string) => ({
    source_pod_id: 'p1',
    source_title: 'Sunday Run',
    payload: JSON.stringify({ location_id: payloadLocation }),
    step: 1,
    notices: [],
  });

  it('opens the stepper on the copied form and shows the Host Again notice, naming no city when it is the header city', () => {
    h.hostAgain = { prefill: prefill('loc1'), loading: false, failed: false };
    page();
    expect(screen.getByTestId('host-again')).toHaveAttribute('data-title', 'Sunday Run');
    expect(screen.getByTestId('host-again')).toHaveAttribute('data-city', '');
    // The server numbers a Host Again copy in the five-step stepper: its Basics (1) is now Details (3).
    expect(h.stepper?.initialStep).toBe(3);
  });

  it('names the copied pod city when it is not the header city', () => {
    h.hostAgain = { prefill: prefill('loc2'), loading: false, failed: false };
    page();
    expect(screen.getByTestId('host-again')).toHaveAttribute('data-city', expect.stringContaining('Goa'));
  });

  it('names no city when the copied city is not among the known locations', () => {
    h.hostAgain = { prefill: prefill('gone'), loading: false, failed: false };
    page();
    expect(screen.getByTestId('host-again')).toHaveAttribute('data-city', '');
  });

  it('shows no notice for a plain new pod', () => {
    page();
    expect(screen.queryByTestId('host-again')).not.toBeInTheDocument();
  });

  it('opens a plain new pod on the Start screen, and a Host Again copy straight on the stepper', () => {
    h.partner = { values: null as unknown as object, pinnedVenueId: null, loading: false, error: null };
    const { unmount } = page();
    expect(h.gate.fresh).toBe(true);
    unmount();
    h.hostAgain = { prefill: prefill('loc1'), loading: false, failed: false };
    page();
    expect(h.gate.fresh).toBe(false);
  });

  it('hands the stepper the category picked on the Start screen, over the fresh form', () => {
    h.partner = { values: null as unknown as object, pinnedVenueId: null, loading: false, error: null };
    h.gate.category = 's1|u1';
    page();
    expect(h.stepper?.initialValues).toMatchObject({ host_category_key: 's1|u1', location_id: 'loc1' });
  });

  it('opens a resumed draft straight on the stepper', () => {
    h.partner = { values: null as unknown as object, pinnedVenueId: null, loading: false, error: null };
    h.draft = { data: { myPodDraft: { id: DRAFT_ID, payload: JSON.stringify({ location_id: 'loc1' }), step: 2 } }, loading: false };
    page();
    expect(h.gate.fresh).toBe(false);
  });

  it('opens nothing but an error when the copy could not be read', () => {
    h.hostAgain = { prefill: null, loading: false, failed: true };
    page();
    expect(screen.getByTestId('create-pod-page-error')).toHaveTextContent(fallbackT('mweb.hostPodActions.hostAgainFailed'));
    expect(screen.queryByTestId('stepper')).not.toBeInTheDocument();
  });

  it('shows the options error before the copy error, and the prefill error when there is no options error', () => {
    h.options = { data: undefined, loading: false, error: new Error('Options down') };
    h.hostAgain = { prefill: null, loading: false, failed: true };
    const { unmount } = page();
    expect(screen.getByTestId('create-pod-page-error')).toHaveTextContent('Options down');
    unmount();
    h.options = { data: hostOptions(), loading: false, error: undefined };
    h.partner = { values: {}, pinnedVenueId: null, loading: false, error: 'Request gone' };
    page();
    expect(screen.getByTestId('create-pod-page-error')).toHaveTextContent('Request gone');
  });

  it('shows the loader while the copy is read', () => {
    h.hostAgain = { prefill: null, loading: true, failed: false };
    page();
    expect(screen.getByTestId('create-pod-loading')).toBeInTheDocument();
  });
});

describe('CreatePodPage saving and moderating', () => {
  it('hands the stepper the draft id from the URL and saves through the server under it', async () => {
    h.save.mockResolvedValue({ data: { savePodDraft: { id: DRAFT_ID } } });
    page();
    expect(h.stepper?.initialDraftId).toBe(DRAFT_ID);
    let id = '';
    await act(async () => {
      id = await h.stepper?.onSaveDraft(DRAFT_ID, { payload: '{}', step: 1 });
    });
    expect(h.save).toHaveBeenCalledWith({
      variables: { draft_id: DRAFT_ID, input: { payload: '{}', step: 1 } },
      context: { fetchOptions: { keepalive: false } },
    });
    expect(id).toBe(DRAFT_ID);
  });

  it('sends the last save with keepalive while the page unloads, so it outlives the tab', async () => {
    h.save.mockResolvedValue({ data: { savePodDraft: { id: DRAFT_ID } } });
    page();
    await act(async () => {
      await h.stepper?.onSaveDraft(DRAFT_ID, { payload: '{}', step: 2 }, { keepalive: true });
    });
    expect(h.save).toHaveBeenCalledWith(expect.objectContaining({ context: { fetchOptions: { keepalive: true } } }));
  });

  it('runs content moderation and hands back the verdict', async () => {
    h.moderate.mockResolvedValue({ data: { moderatePodContent: { ok: false, violations: [{ field: 'pod_title' }] } } });
    page();
    let verdict: unknown;
    await act(async () => {
      verdict = await h.stepper?.onModerate({ pod_title: 'x' });
    });
    expect(h.moderate).toHaveBeenCalledWith({ variables: { input: { pod_title: 'x' } } });
    expect(verdict).toEqual({ ok: false, violations: [{ field: 'pod_title' }] });
  });

  it('passes the publish handler and the pinned venue from a pod request to the stepper', () => {
    h.partner = { values: { venue_id: 'v1' }, pinnedVenueId: 'v1', loading: false, error: null };
    page();
    expect(h.stepper?.onPublish).toBe(h.publish);
    expect(h.stepper?.pinnedVenueId).toBe('v1');
  });

  it('lets a legacy host whose profile is approved create pods without the role, and sends others to become hosts', () => {
    h.options = { data: hostOptions({ me: { user_id: 'u1', roles: [] }, myHost: { status: 'APPROVED' } }), loading: false, error: undefined };
    const { unmount } = page();
    expect(screen.getByTestId('stepper')).toBeInTheDocument();
    unmount();
    h.options = { data: hostOptions({ me: { user_id: 'u1' }, myHost: { status: 'APPROVED', is_active: false } }), loading: false, error: undefined };
    page();
    expect(screen.getByTestId('create-pod-not-host')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('create-pod-become-host'));
    expect(h.navigate).toHaveBeenCalledWith('/become-host');
  });

  it('treats missing option lists as empty and closes to host management', async () => {
    h.options = { data: { me: { roles: ['HOST'] } }, loading: false, error: undefined };
    page();
    expect(h.stepper?.clubs).toEqual([]);
    expect(h.stepper?.viewerUserId).toBe('');
    fireEvent.click(screen.getByTestId('create-pod-page-close'));
    await waitFor(() => expect(h.navigate).toHaveBeenCalledWith('/host/pods'));
  });

  it('shows a not-host panel when the host profile is missing altogether', () => {
    h.options = { data: { me: null }, loading: false, error: undefined };
    page();
    expect(screen.getByTestId('create-pod-not-host')).toBeInTheDocument();
  });
});

describe('CreatePodPage from "Pick This Venue for Pod"', () => {
  const padel = { super_category_id: 's1', category_id: 'c1', sub_category_id: 'u1', super_category_name: 'For You', category_name: 'Sports', sub_category_name: 'Padel' };
  const yoga = { ...padel, sub_category_id: 'u2', sub_category_name: 'Yoga' };
  const cricket = { ...padel, sub_category_id: 'u3', sub_category_name: 'Cricket' };
  const pickAt = (venueCategories: object[]) => ({
    data: hostOptions({
      publicVenues: [{ id: 'v1', location_id: 'loc2', locality: '', venue_categories: venueCategories }],
      myHost: { status: 'APPROVED', is_active: true, host_categories: [padel, yoga] },
    }),
    loading: false,
    error: undefined,
  });

  it('opens a new physical pod at the picked venue, in its city, with the venue kept on offer', () => {
    h.options = pickAt([padel, yoga]);
    page(`/create-pod/${DRAFT_ID}?pick_venue=v1`);
    expect(h.stepper?.initialValues).toMatchObject({ pod_mode: 'PHYSICAL', venue_id: 'v1', location_id: 'loc2' });
    expect(h.stepper?.initialStep).toBe(0);
    expect(h.stepper?.pickedVenueId).toBe('v1');
    expect(h.stepper?.pinnedVenueId).toBe('v1');
    expect(h.stepper?.hostCategories).toEqual([padel, yoga]);
    // A picked venue has already chosen where: no Start screen.
    expect(h.gate.fresh).toBe(false);
  });

  it('offers only the host categories the venue hosts, and picks a lone one', () => {
    h.options = pickAt([yoga]);
    page(`/create-pod/${DRAFT_ID}?pick_venue=v1`);
    expect(h.stepper?.hostCategories).toEqual([yoga]);
    expect(h.stepper?.initialStep).toBe(1);
    expect(h.stepper?.initialValues.host_category_key).toBeTruthy();
  });

  it('ignores a venue that hosts none of the host categories — every category stays on offer', () => {
    h.options = pickAt([cricket]);
    page(`/create-pod/${DRAFT_ID}?pick_venue=v1`);
    expect(h.stepper?.pickedVenueId).toBeUndefined();
    expect(h.stepper?.initialValues.venue_id ?? '').toBe('');
    expect(h.stepper?.hostCategories).toEqual([padel, yoga]);
  });

  it('lets a Pod Request keep its own venue over a picked one', () => {
    h.partner = { values: { venue_id: 'v1' }, pinnedVenueId: 'v1', loading: false, error: null };
    h.options = { data: hostOptions({ publicVenues: [{ id: 'v1' }, { id: 'v2' }] }), loading: false, error: undefined };
    page(`/create-pod/${DRAFT_ID}?pick_venue=v2&partner_request_id=r1`);
    expect(h.stepper?.initialValues.venue_id).toBe('v1');
    expect(h.stepper?.pickedVenueId).toBeUndefined();
  });
});
