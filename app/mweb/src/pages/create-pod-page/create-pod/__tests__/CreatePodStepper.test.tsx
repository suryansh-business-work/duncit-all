import '@testing-library/jest-dom/vitest';
import { render, screen, waitFor, act, fireEvent } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { gql } from '@apollo/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DRAFT_AUTOSAVE_DEBOUNCE_MS, createPodScreenCopy, type CreatePodScreen } from '@duncit/utils';
import CreatePodStepper from '../CreatePodStepper';
import { STEP_TITLES } from '../create-pod.form';
import { fallbackT } from '../../../../i18n/fallback';
import { blankCreatePodForm, type CreatePodFormValues } from '../create-pod.types';

// A controllable feature-flag value for the products section.
const flagState = vi.hoisted(() => ({ value: false }));
vi.mock('../../../../hooks/useFeatureFlag', () => ({
  useFeatureFlag: () => flagState.value,
}));

// NOT mocked: @duncit/utils is pure and its category filter is the behaviour
// this stepper exists to enforce. It used to be stubbed to a pass-through, which
// meant mWeb had zero coverage of the pod-category product rule while the native
// twin had real tests (rule 27). The dedicated cases live in
// ProductCategoryFilter.test.tsx.

// The blocked-content dialog: render each violation and expose jump/close.
vi.mock('@duncit/ui', () => ({
  ModerationBlockedDialog: ({
    violations,
    onJump,
    onClose,
  }: {
    violations: { id: string; message: string; stepIndex: number }[];
    onJump: (step: number) => void;
    onClose: () => void;
  }) =>
    violations.length === 0 ? null : (
      <div data-testid="blocked-dialog">
        {violations.map((v) => (
          <button key={v.id} type="button" onClick={() => onJump(v.stepIndex)}>
            {v.message}
          </button>
        ))}
        <button type="button" onClick={onClose}>
          close-blocked
        </button>
      </div>
    ),
}));

// StepHero renders the title so we can assert which step is visible.
vi.mock('../StepHero', () => ({
  default: ({ title }: { title: string }) => <h2>{title}</h2>,
}));

// Step doubles: identify themselves; Money says whether it carries the venue
// offer, and Details mutates the form (dirty autosave) and offers its Edit.
vi.mock('../steps/WhatStep', () => ({
  default: () => <div>WhatStep</div>,
}));
vi.mock('../steps/WhereWhenStep', () => ({
  default: () => <div>WhereWhenStep</div>,
}));
vi.mock('../steps/MoneyStep', () => ({
  default: ({ sendsOffer }: { sendsOffer: boolean }) => <div>{sendsOffer ? 'MoneyStep with offer' : 'MoneyStep ticket only'}</div>,
}));
vi.mock('../steps/DetailsStep', () => ({
  default: ({
    form,
    onEdit,
  }: {
    form: { setValue: (n: string, v: unknown, o?: unknown) => void };
    onEdit: (screen: string) => void;
  }) => (
    <div>
      <span>DetailsStep</span>
      <button
        type="button"
        onClick={() => form.setValue('pod_title', 'A Freshly Edited Title', { shouldDirty: true })}
      >
        edit-title
      </button>
      <button type="button" onClick={() => onEdit('time')}>
        edit-when
      </button>
    </div>
  ),
}));
vi.mock('../steps/VenueSlotStep', async () => ({
  default: () => <div>VenueSlotStep</div>,
  VENUE_AVAILABLE_SLOTS: gql`
    query CreatePodVenueSlots($venue_id: ID!) {
      venueAvailableSlots(venue_id: $venue_id) {
        id
      }
    }
  `,
  // The stepper sizes the pod from the booked space — the real (pure) helper.
  venueSpaces: (await vi.importActual<typeof import('../steps/venueSpaces')>('../steps/venueSpaces')).venueSpaces,
}));

/** The Next button names the screen it leads to ("Next: Ticket"). */
const NEXT = /^Next/;

/** A screen's title, as the hero (stubbed above) shows it. */
const title = (screen: CreatePodScreen, podMode = 'VIRTUAL') => fallbackT(createPodScreenCopy(screen, podMode).title);
const nextTo = (screen: CreatePodScreen, podMode = 'VIRTUAL') =>
  fallbackT('mweb.createPod.nextTo', { vars: { step: fallbackT(createPodScreenCopy(screen, podMode).name) } });

const pressNext = () =>
  act(async () => {
    fireEvent.click(screen.getByRole('button', { name: NEXT }));
  });

const future = new Date(Date.now() + 7 * 24 * 3600 * 1000);

const validVirtual = (over: Partial<CreatePodFormValues> = {}): CreatePodFormValues => ({
  ...blankCreatePodForm,
  location_id: 'loc1',
  host_category_key: 'sup|sub',
  pod_title: 'A Valid Pod Title',
  club_id: 'club1',
  pod_mode: 'VIRTUAL',
  // Picked from the shared platform list, not typed.
  meeting_platform: 'ZOOM',
  meeting_url: 'https://zoom.us/j/123',
  pod_description: 'A sufficiently long description of the pod.',
  pod_date_time: future,
  // A virtual pod needs an end — its window is what marks a member present.
  pod_end_date_time: new Date(future.getTime() + 2 * 3600 * 1000),
  pod_type: 'FREE',
  pod_amount: 0,
  // A free pod says why it is free and accepts Duncit's free policy.
  free_reason: 'INITIATIVE',
  free_accepted: true,
  media_text: 'https://cdn.example.com/cover.jpg',
  what_this_pod_offers: ['Great fun'],
  agreed_to_terms: true,
  ...over,
});

const hostCat = {
  super_category_id: 'sup',
  category_id: 'cat',
  sub_category_id: 'sub',
  super_category_name: 'Sports',
  category_name: 'Running',
  sub_category_name: 'Trail',
};

function setup(props: Partial<React.ComponentProps<typeof CreatePodStepper>> = {}) {
  const onSaveDraft = vi.fn().mockResolvedValue('draft-1');
  const onModerate = vi.fn().mockResolvedValue({ allowed: true, violations: [] });
  const onPublish = vi.fn().mockResolvedValue(undefined);
  const utils = render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={[]}>
      <CreatePodStepper
        initialValues={validVirtual()}
        initialStep={0}
        initialDraftId="draft-1"
        clubs={[]}
        locations={[]}
        venues={[]}
        products={[]}
        subCategories={[]}
        hostCategories={[]}
        viewerUserId="u1"
        onSaveDraft={onSaveDraft}
        onModerate={onModerate}
        onPublish={onPublish}
        {...props}
      />
    </MockedProvider>,
  );
  return { ...utils, onSaveDraft, onModerate, onPublish };
}

/** A saved Details draft opens on the pod page; Next leads to Review, where Create Pod is. */
async function setupOnReview(props: Partial<React.ComponentProps<typeof CreatePodStepper>> = {}) {
  const utils = setup({ initialStep: 3, ...props });
  await pressNext();
  await screen.findByRole('button', { name: 'Create Pod' });
  return utils;
}

beforeEach(() => {
  flagState.value = false;
  vi.clearAllMocks();
});

describe('CreatePodStepper', () => {
  it('renders the first screen with its title', () => {
    setup();
    // What comes first; the review comes last.
    expect(screen.getByText(title('category'))).toBeInTheDocument();
    expect(screen.getByText('WhatStep')).toBeInTheDocument();
    expect(screen.queryByText('DetailsStep')).not.toBeInTheDocument();
  });

  it('names the screen Next leads to', () => {
    setup({ initialValues: validVirtual({ pod_mode: 'PHYSICAL' }) });
    expect(screen.getByRole('button', { name: nextTo('place', 'PHYSICAL') })).toBeInTheDocument();
  });

  it('walks a virtual pod one screen at a time to Review, where Next becomes Create Pod', async () => {
    const { onSaveDraft } = setup();
    // A virtual pod's venue screen is its meeting, and it sends no venue offer.
    const walk: CreatePodScreen[] = ['place', 'venue', 'time', 'ticket', 'page', 'review'];
    for (const target of walk) {
      expect(screen.getByRole('button', { name: nextTo(target) })).toBeInTheDocument();
      await pressNext();
      expect(await screen.findByText(title(target))).toBeInTheDocument();
    }
    expect(screen.queryByRole('button', { name: NEXT })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create Pod' })).toBeInTheDocument();
    // The draft still stores the four-step number.
    await waitFor(() => expect(onSaveDraft).toHaveBeenLastCalledWith('draft-1', expect.objectContaining({ step: 3 }), { keepalive: false }));
  });

  it('advances to the next step and persists a draft when values are valid', async () => {
    const { onSaveDraft } = setup();
    fireEvent.click(screen.getByRole('button', { name: NEXT }));
    expect(await screen.findByText(title('place'))).toBeInTheDocument();
    expect(screen.getByText('WhereWhenStep')).toBeInTheDocument();
    // The draft is saved against the step the host moved to.
    await waitFor(() => expect(onSaveDraft).toHaveBeenCalledWith('draft-1', expect.objectContaining({ step: 1 }), { keepalive: false }));
  });

  it('blocks Next on What when a multi-category host has not picked a category', async () => {
    const { onSaveDraft } = setup({
      hostCategories: [hostCat, { ...hostCat, sub_category_id: 'sub2' }],
      initialValues: validVirtual({ host_category_key: '' }),
    });
    expect(screen.getByText(title('category'))).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: NEXT }));
    });
    // Category gate keeps us on What and nothing is persisted.
    expect(screen.getByText('WhatStep')).toBeInTheDocument();
    expect(screen.queryByText('WhereWhenStep')).not.toBeInTheDocument();
    expect(onSaveDraft).not.toHaveBeenCalled();
  });

  it('auto-selects the sole host category so it advances past What', async () => {
    const { onSaveDraft } = setup({
      hostCategories: [hostCat],
      initialValues: validVirtual({ host_category_key: '' }),
    });
    fireEvent.click(screen.getByRole('button', { name: NEXT }));
    expect(await screen.findByText('WhereWhenStep')).toBeInTheDocument();
    // The sole category key (Super|Sub) is what got saved.
    await waitFor(() =>
      expect(onSaveDraft).toHaveBeenCalledWith(
        'draft-1',
        expect.objectContaining({ step: 1, payload: expect.stringContaining('"host_category_key":"sup|sub"') }),
        { keepalive: false },
      ),
    );
  });

  it('goes back to the previous screen', async () => {
    setup({ initialStep: 1 });
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(await screen.findByText(title('category'))).toBeInTheDocument();
  });

  it('takes a virtual pod from its meeting to Money with only the ticket — it sends no venue offer', async () => {
    const { onSaveDraft } = setup({ initialStep: 1 });
    await pressNext();
    expect(await screen.findByText(title('venue'))).toBeInTheDocument();
    await pressNext();
    expect(await screen.findByText(title('time'))).toBeInTheDocument();
    await pressNext();
    expect(await screen.findByText(title('ticket'))).toBeInTheDocument();
    expect(screen.getByText('MoneyStep ticket only')).toBeInTheDocument();
    await waitFor(() => expect(onSaveDraft).toHaveBeenCalledWith('draft-1', expect.objectContaining({ step: 2 }), { keepalive: false }));
  });

  it('holds a physical offer pod on Offer until its offer is complete, and Back returns to Time', async () => {
    setup({ initialStep: 2, initialValues: validVirtual({ pod_mode: 'PHYSICAL', venue_id: 'venue-1' }) });
    expect(screen.getByText(title('offer', 'PHYSICAL'))).toBeInTheDocument();
    expect(screen.getByText('MoneyStep with offer')).toBeInTheDocument();
    // An offer with no terms does not leave the screen.
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: NEXT }));
    });
    expect(screen.getByText('MoneyStep with offer')).toBeInTheDocument();
    expect(screen.queryByText('DetailsStep')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(await screen.findByText(title('time', 'PHYSICAL'))).toBeInTheDocument();
    expect(screen.getByText('WhereWhenStep')).toBeInTheDocument();
  });

  it('shows a Pod Request pod no venue offer on Money — it books the slot its request holds', () => {
    setup({
      initialStep: 2,
      initialValues: validVirtual({ pod_mode: 'PHYSICAL', venue_id: 'venue-1', partner_request_id: 'req-1', venue_slot_id: 'slot-1' }),
    });
    expect(screen.getByText('MoneyStep ticket only')).toBeInTheDocument();
  });

  it('clamps a step past the last onto Details, which opens on the pod page', () => {
    setup({ initialStep: 9 });
    expect(screen.getByText(title('page'))).toBeInTheDocument();
    expect(screen.getByText('DetailsStep')).toBeInTheDocument();
  });

  it("returns to Time from the summary's Edit on Review", async () => {
    await setupOnReview();
    fireEvent.click(screen.getByRole('button', { name: 'edit-when' }));
    expect(await screen.findByText('WhereWhenStep')).toBeInTheDocument();
    expect(screen.getByText(title('time'))).toBeInTheDocument();
  });

  it('publishes: moderates, persists then calls onPublish on the last screen', async () => {
    const { onModerate, onPublish } = await setupOnReview();
    fireEvent.click(screen.getByRole('button', { name: 'Create Pod' }));
    await waitFor(() => expect(onModerate).toHaveBeenCalled());
    await waitFor(() => expect(onPublish).toHaveBeenCalled());
  });

  it('shows the moderation dialog and jumps to the offending step when blocked', async () => {
    const onModerate = vi.fn().mockResolvedValue({
      allowed: false,
      violations: [{ field: 'pod_description', step: '', type: 'contact', message: 'No contact info allowed' }],
    });
    const { onPublish } = await setupOnReview({ onModerate });
    fireEvent.click(screen.getByRole('button', { name: 'Create Pod' }));
    expect(await screen.findByTestId('blocked-dialog')).toBeInTheDocument();
    expect(onPublish).not.toHaveBeenCalled();
    // Jump moves to the field's step (pod_description -> Details) and closes the dialog.
    fireEvent.click(screen.getByRole('button', { name: 'No contact info allowed' }));
    await waitFor(() => expect(screen.queryByTestId('blocked-dialog')).not.toBeInTheDocument());
    expect(screen.getByText(title('page'))).toBeInTheDocument();
    expect(screen.getByText('DetailsStep')).toBeInTheDocument();
  });

  it('closes the moderation dialog via its close action', async () => {
    const onModerate = vi.fn().mockResolvedValue({
      allowed: false,
      violations: [{ field: 'pod_title', step: '', type: 'x', message: 'Bad title' }],
    });
    await setupOnReview({ onModerate });
    fireEvent.click(screen.getByRole('button', { name: 'Create Pod' }));
    await screen.findByTestId('blocked-dialog');
    fireEvent.click(screen.getByRole('button', { name: 'close-blocked' }));
    await waitFor(() => expect(screen.queryByTestId('blocked-dialog')).not.toBeInTheDocument());
  });

  it('shows a generic error alert when publishing fails', async () => {
    const onPublish = vi.fn().mockRejectedValue(new Error('Server exploded'));
    await setupOnReview({ onPublish });
    fireEvent.click(screen.getByRole('button', { name: 'Create Pod' }));
    expect(await screen.findByText('Server exploded')).toBeInTheDocument();
  });

  it('clears stale product values from a draft when the products flag is off', () => {
    setup({
      initialValues: validVirtual({ products_enabled: true, product_requests: [{ product_id: 'p1', quantity: 2 }] }),
    });
    // Effect ran without throwing; the first step still renders.
    expect(screen.getByText('WhatStep')).toBeInTheDocument();
  });

  describe('autosave', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    const editTitle = async () => {
      await act(async () => {
        screen.getByRole('button', { name: 'edit-title' }).click();
      });
    };
    const pause = async (ms = DRAFT_AUTOSAVE_DEBOUNCE_MS) => {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(ms);
      });
    };

    it('writes nothing when Create Pod is only opened, even with a sole category filled in', async () => {
      const { onSaveDraft } = setup({ hostCategories: [hostCat], initialValues: validVirtual({ host_category_key: '' }) });
      await pause(DRAFT_AUTOSAVE_DEBOUNCE_MS * 3);
      expect(onSaveDraft).not.toHaveBeenCalled();
    });

    it('saves the edit once the host pauses, under the draft id from the URL', async () => {
      const { onSaveDraft } = setup({ initialStep: 3 });
      await editTitle();
      await pause(DRAFT_AUTOSAVE_DEBOUNCE_MS - 1);
      expect(onSaveDraft).not.toHaveBeenCalled();
      await pause(1);
      expect(onSaveDraft).toHaveBeenCalledTimes(1);
      expect(onSaveDraft).toHaveBeenCalledWith(
        'draft-1',
        expect.objectContaining({ step: 3, pod_title: 'A Freshly Edited Title' }),
        { keepalive: false },
      );
    });

    it('hands the page the save status as it moves from saving to saved', async () => {
      const onAutosave = vi.fn();
      // The save is held open so the page can be seen in the "saving" state.
      let finish: (id: string) => void = () => undefined;
      const onSaveDraft = vi.fn(
        () =>
          new Promise<string>((resolve) => {
            finish = resolve;
          }),
      );
      setup({ initialStep: 3, onAutosave, onSaveDraft });
      expect(onAutosave).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'idle', unsaved: false }));
      await editTitle();
      expect(onAutosave).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'idle', unsaved: true }));
      await pause();
      expect(onAutosave).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'saving', unsaved: true }));
      await act(async () => finish('draft-1'));
      expect(onAutosave).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'saved', unsaved: false }));
    });

    it('shows an error status when the save fails', async () => {
      const onAutosave = vi.fn();
      setup({ initialStep: 3, onAutosave, onSaveDraft: vi.fn().mockRejectedValue(new Error('offline')) });
      await editTitle();
      await pause();
      expect(onAutosave).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'error', unsaved: true }));
    });

    it('warns before a refresh with unsaved edits and sends them with keepalive', async () => {
      const { onSaveDraft } = setup({ initialStep: 3 });
      await editTitle();
      const event = new Event('beforeunload', { cancelable: true });
      await act(async () => {
        globalThis.dispatchEvent(event);
      });
      expect(event.defaultPrevented).toBe(true);
      expect(onSaveDraft).toHaveBeenCalledWith('draft-1', expect.objectContaining({ pod_title: 'A Freshly Edited Title' }), {
        keepalive: true,
      });
    });

    it('lets a refresh through without a warning when everything is saved', async () => {
      const { onSaveDraft } = setup({ initialStep: 3 });
      const event = new Event('beforeunload', { cancelable: true });
      globalThis.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
      expect(onSaveDraft).not.toHaveBeenCalled();
    });

    it('saves unsaved edits when the page is hidden', async () => {
      const { onSaveDraft } = setup({ initialStep: 3 });
      await editTitle();
      const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
      await act(async () => {
        document.dispatchEvent(new Event('visibilitychange'));
      });
      visibility.mockRestore();
      expect(onSaveDraft).toHaveBeenCalledWith('draft-1', expect.anything(), { keepalive: true });
    });

    it('saves unsaved edits when the host leaves inside the app', async () => {
      const { onSaveDraft, unmount } = setup({ initialStep: 3 });
      await editTitle();
      await act(async () => {
        unmount();
      });
      expect(onSaveDraft).toHaveBeenCalledWith('draft-1', expect.objectContaining({ pod_title: 'A Freshly Edited Title' }), {
        keepalive: false,
      });
    });

    it('publishes the draft it just saved, and saves nothing after the publish', async () => {
      const { onSaveDraft, onPublish } = setup({ initialStep: 3 });
      await editTitle();
      await pressNext();
      await vi.waitFor(() => expect(screen.getByRole('button', { name: 'Create Pod' })).toBeInTheDocument());
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Create Pod' }));
      });
      await vi.waitFor(() => expect(onPublish).toHaveBeenCalledWith('draft-1', expect.anything()));
      const saves = onSaveDraft.mock.calls.length;
      await pause(DRAFT_AUTOSAVE_DEBOUNCE_MS * 3);
      expect(onSaveDraft.mock.calls.length).toBe(saves);
    });
  });

  it('pins a violation on an unknown field to the title and jumps to its step', async () => {
    const onModerate = vi.fn().mockResolvedValue({
      allowed: false,
      violations: [{ field: 'something_new', step: '', type: 'x', message: 'Unknown field problem' }],
    });
    await setupOnReview({ onModerate });
    fireEvent.click(screen.getByRole('button', { name: 'Create Pod' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Unknown field problem' }));
    await waitFor(() => expect(screen.getByText('DetailsStep')).toBeInTheDocument());
  });

  it('shows the generic failure wording when publishing fails with something that is not an Error', async () => {
    const onPublish = vi.fn().mockRejectedValue('boom');
    await setupOnReview({ onPublish });
    fireEvent.click(screen.getByRole('button', { name: 'Create Pod' }));
    expect(await screen.findByText(fallbackT('mweb.createPod.createFailed'))).toBeInTheDocument();
  });

  it('publishes without stale product rows when the products flag is off', async () => {
    const { onPublish } = await setupOnReview({
      initialValues: validVirtual({ products_enabled: true, product_requests: [{ product_id: 'p1', quantity: 2 }] }),
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create Pod' }));
    await waitFor(() => expect(onPublish).toHaveBeenCalled());
    const input = onPublish.mock.calls[0][1];
    expect(input.products_enabled).toBeFalsy();
    expect(input.product_requests ?? []).toEqual([]);
  });

  it('keeps product rows when the products flag is on', async () => {
    flagState.value = true;
    const { onPublish } = await setupOnReview({
      initialValues: validVirtual({ products_enabled: true, product_requests: [{ product_id: 'p1', quantity: 2 }] }),
      products: [{ id: 'p1', name: 'Mat' } as never],
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create Pod' }));
    await waitFor(() => expect(onPublish).toHaveBeenCalled());
  });

  describe('blocked steps', () => {
    const twoCategories = [hostCat, { ...hostCat, sub_category_id: 'sub2' }];

    it('says how many details a blocked Next waits on, by the button, and nudges it on a second press', async () => {
      setup({ hostCategories: twoCategories, initialValues: validVirtual({ host_category_key: '' }) });
      expect(screen.queryByTestId('create-pod-step-blocked')).not.toBeInTheDocument();
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: NEXT }));
      });
      const notice = await screen.findByTestId('create-pod-step-blocked');
      expect(screen.getByRole('alert')).toHaveTextContent(fallbackT('mweb.createPod.stepBlocked', { count: 1 }));
      expect(notice).toHaveTextContent(fallbackT('mweb.createPod.stepBlockedShow'));
      // "Show me" is a button that stays put (the step doubles draw no field).
      fireEvent.click(screen.getByTestId('create-pod-step-blocked-action'));
      expect(screen.getByText('WhatStep')).toBeInTheDocument();
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: NEXT }));
      });
      // Remounted for the second press, so it plays its nudge again.
      expect(screen.getByTestId('create-pod-step-blocked')).not.toBe(notice);
    });

    it('opens the screen that holds the error when the schema refuses Create Pod', async () => {
      const { onModerate, onPublish } = await setupOnReview({
        hostCategories: twoCategories,
        initialValues: validVirtual({ host_category_key: '' }),
      });
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Create Pod' }));
      });
      expect(await screen.findByText('WhatStep')).toBeInTheDocument();
      expect(screen.getByTestId('create-pod-step-blocked')).toHaveTextContent(
        fallbackT('mweb.createPod.stepBlocked', { count: 1 }),
      );
      expect(onModerate).not.toHaveBeenCalled();
      expect(onPublish).not.toHaveBeenCalled();
    });

    it('slides a step in from the side the host is heading', async () => {
      setup({ initialStep: 1 });
      expect(screen.getByTestId('create-pod-step-transition')).toHaveAttribute('data-direction', 'forward');
      fireEvent.click(screen.getByRole('button', { name: 'Back' }));
      await screen.findByText('WhatStep');
      expect(screen.getByTestId('create-pod-step-transition')).toHaveAttribute('data-direction', 'back');
      fireEvent.click(screen.getByRole('button', { name: NEXT }));
      await screen.findByText('WhereWhenStep');
      expect(screen.getByTestId('create-pod-step-transition')).toHaveAttribute('data-direction', 'forward');
    });

    it('says why a paid Create Pod is held and takes the host back to Money', async () => {
      // No earnings projection has come back, so the price is not yet shown to cover the costs.
      const { onPublish } = await setupOnReview({
        initialValues: validVirtual({ pod_type: 'PAID', pod_amount: 500, free_reason: '', free_accepted: false }),
      });
      expect(screen.getByTestId('create-pod-publish-blocked')).toHaveTextContent(fallbackT('mweb.createPod.publishBlocked'));
      expect(screen.getByRole('button', { name: 'Create Pod' })).toBeDisabled();
      fireEvent.click(
        screen.getByRole('button', { name: fallbackT('mweb.createPod.stepGoBack', { vars: { step: STEP_TITLES[2] } }) }),
      );
      expect(await screen.findByText('MoneyStep ticket only')).toBeInTheDocument();
      expect(screen.queryByTestId('create-pod-publish-blocked')).not.toBeInTheDocument();
      expect(onPublish).not.toHaveBeenCalled();
    });
  });
});
