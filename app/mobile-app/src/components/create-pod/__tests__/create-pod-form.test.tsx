import { format } from 'date-fns';
import { CREATE_POD_STEPPER_VERSION, resumeCreatePodStep } from '@duncit/utils';

import {
  STEP_FIELDS,
  STEP_TITLES,
  asksMinPaidGuests,
  buildCreatePodInput,
  createPodSchema,
  hydrateDraft,
  makeCreatePodSchema,
  parseDateTimeText,
  serializeDraft,
  stepFieldsFor,
} from '@/components/create-pod/create-pod.form';
import { podToCreatePodForm } from '@/components/create-pod/pod-to-form';
import {
  blankCreatePodForm,
  type CreatePodFormValues,
} from '@/components/create-pod/create-pod.types';

// With no admin settings loaded the schedule is typed in the fallback pattern:
// the keyboard form of 'dd MMM yyyy' plus 'hh:mm a'.
const TYPED_PATTERN = 'dd MM yyyy hh:mm a';
const futureStart = new Date(Date.now() + 24 * 3_600_000);
const futureText = format(futureStart, TYPED_PATTERN);
const futureEndText = format(new Date(futureStart.getTime() + 2 * 3_600_000), TYPED_PATTERN);
const pastText = '01 01 2020 10:00 AM';

// A virtual pod has no venue slot to close it, so it carries its own end, and
// its platform is picked from the shared list.
const virtualPod: Partial<CreatePodFormValues> = {
  pod_mode: 'VIRTUAL',
  venue_id: '',
  venue_slot_id: '',
  venue_space_label: '',
  meeting_platform: 'GOOGLE_MEET',
  meeting_url: 'https://meet.duncit.com/x',
  pod_end_date_time_text: futureEndText,
};

const valid = (over: Partial<CreatePodFormValues> = {}): CreatePodFormValues => ({
  ...blankCreatePodForm,
  // A pod always belongs to one of the host's approved categories — the picker
  // above the title is required.
  host_category_key: 'sc-sports|sub-hiking',
  pod_title: 'Sunday community hike',
  club_id: 'club-1',
  venue_id: 'venue-1',
  venue_slot_id: 'slot-1',
  venue_space_label: 'Main Hall',
  pod_description: 'A relaxed group hike around the lake.',
  pod_date_time_text: futureText,
  // The blank default is invalid on purpose — a paid pod must carry a price.
  pod_amount_text: '499',
  media_text: 'https://cdn/img.jpg',
  what_this_pod_offers: ['Snacks'],
  location_id: 'l1',
  agreed_to_terms: true,
  ...over,
});

const issuesOf = (values: CreatePodFormValues) => {
  const result = createPodSchema.safeParse(values);
  return result.success ? [] : result.error.issues.map((issue) => issue.path.join('.'));
};

/** Why the pod or the venue is free, with the host's acceptance of the policy. */
const justified: Partial<CreatePodFormValues> = { free_reason: 'INITIATIVE', free_accepted: true };

/** An offer to the venue for the window, asking for it FREE — which makes the pod free too. */
const freeVenueOffer: Partial<CreatePodFormValues> = {
  venue_slot_id: '',
  pod_end_date_time_text: futureEndText,
  venue_offer_model: 'FREE',
  venue_offer_rate: '',
  venue_offer_offerings: 'A projector',
  pod_type: 'FREE',
  pod_amount_text: '0',
};

describe('parseDateTimeText', () => {
  it('parses valid text and rejects bad formats/impossible dates', () => {
    expect(parseDateTimeText(futureText)).toBeInstanceOf(Date);
    expect(parseDateTimeText('15 07 2026 06:30 pm')).toEqual(new Date(2026, 6, 15, 18, 30));
    expect(parseDateTimeText('')).toBeNull();
    // The old ISO-ish shape is no longer the admin's pattern.
    expect(parseDateTimeText('2026-07-15 18:30')).toBeNull();
    expect(parseDateTimeText('31 02 2026 06:30 PM')).toBeNull();
    expect(parseDateTimeText('01-07-2026 18:00')).toBeNull();
    expect(parseDateTimeText('2026-13-45 99:99')).toBeNull();
  });
});

describe('createPodSchema', () => {
  it('accepts a valid physical pod and exposes a field group per step (4 steps)', () => {
    expect(createPodSchema.safeParse(valid()).success).toBe(true);
    expect(STEP_FIELDS).toHaveLength(STEP_TITLES.length);
    expect(STEP_TITLES).toEqual(['What', 'Where & when', 'Money', 'Details']);
    expect(STEP_FIELDS[0]).toEqual(['host_category_key', 'pod_mode']);
    // Where & when holds the window and the guests; the offer's terms wait for Money.
    expect(STEP_FIELDS[1]).not.toContain('venue_offer_rate');
    expect(STEP_FIELDS[1]).toEqual(
      expect.arrayContaining([
        'club_id',
        'venue_id',
        'venue_space_label',
        'pod_end_date_time_text',
        'no_of_spots_text',
      ]),
    );
    // Money: the venue offer first, then the ticket and its extras.
    expect(STEP_FIELDS[2]).toEqual(
      expect.arrayContaining([
        'venue_offer_model',
        'venue_offer_rate',
        'venue_offer_offerings',
        'venue_offer_note',
        'pod_amount_text',
        'payment_terms',
      ]),
    );
    // Details closes on the content and the Organizer Terms.
    expect(STEP_FIELDS[3]).toEqual(
      expect.arrayContaining(['pod_title', 'media_text', 'agreed_to_terms']),
    );
    expect(STEP_FIELDS[3]).not.toContain('pod_amount_text');
  });

  it('requires title, club, description, a venue and a booked window for physical pods', () => {
    const result = createPodSchema.safeParse(
      valid({
        pod_title: 'x',
        club_id: '',
        pod_description: 'short',
        venue_id: '',
        venue_slot_id: '',
      }),
    );
    const issues = result.success ? [] : result.error.issues;
    expect(issues.map((issue) => issue.path.join('.'))).toEqual(
      expect.arrayContaining(['pod_title', 'club_id', 'pod_description', 'venue_id']),
    );
    // No held slot and no end time → the offer's window is missing.
    expect(issues.find((issue) => issue.path.join('.') === 'pod_date_time_text')?.message).toBe(
      'Pick a date and time the venue is free',
    );
    expect(issues.map((issue) => issue.path.join('.'))).not.toContain('venue_slot_id');
  });

  it('accepts an offer: no slot id, the whole window picked, a pricing option, an amount and an ask', () => {
    const offer = {
      venue_slot_id: '',
      pod_end_date_time_text: futureEndText,
      venue_offer_model: 'PER_GUEST',
      venue_offer_rate: '300',
      venue_offer_offerings: 'A projector',
    };
    expect(createPodSchema.safeParse(valid(offer)).success).toBe(true);
  });

  it('requires an offer to say what it needs from the venue, within the shared bounds', () => {
    const offer = {
      venue_slot_id: '',
      pod_end_date_time_text: futureEndText,
      venue_offer_model: 'FLAT',
      venue_offer_rate: '5000',
    };
    const result = createPodSchema.safeParse(valid({ ...offer, venue_offer_offerings: ' \n - ' }));
    const issues = result.success ? [] : result.error.issues;
    expect(issues.find((issue) => issue.path[0] === 'venue_offer_offerings')?.message).toBe(
      'Add at least one thing you need from the venue',
    );
    // The note is optional, but bounded like the server bounds it.
    const long = issuesOf(
      valid({ ...offer, venue_offer_offerings: 'Chairs', venue_offer_note: 'x'.repeat(1001) }),
    );
    expect(long).toContain('venue_offer_note');
    expect(long).not.toContain('venue_offer_offerings');
    // A held slot (or a virtual pod) asks the venue nothing.
    expect(issuesOf(valid())).not.toContain('venue_offer_offerings');
    expect(issuesOf(valid(virtualPod))).not.toContain('venue_offer_offerings');
  });

  it('requires the offer to name how the venue is paid, and a positive amount', () => {
    const offer = { venue_slot_id: '', pod_end_date_time_text: futureEndText };
    const missing = issuesOf(valid({ ...offer, venue_offer_model: '', venue_offer_rate: '0' }));
    expect(missing).toEqual(expect.arrayContaining(['venue_offer_model', 'venue_offer_rate']));
    expect(
      issuesOf(valid({ ...offer, venue_offer_model: 'PER_PAX', venue_offer_rate: '300' })),
    ).toContain('venue_offer_model');
    // A held slot carries no offer, so neither field is asked for.
    expect(issuesOf(valid())).not.toContain('venue_offer_model');
  });

  it("holds an offer below the venue's minimum business on its basis", () => {
    const offer = {
      venue_slot_id: '',
      pod_end_date_time_text: futureEndText,
      venue_offer_model: 'PER_GUEST',
      venue_offer_offerings: 'A projector',
    };
    // The floor applies only to the basis the venue named an amount for.
    const floored = makeCreatePodSchema(undefined, undefined, (values) =>
      values.venue_offer_model === 'PER_GUEST' ? { min: 200, text: '₹200 per guest' } : null,
    );
    const rateMessage = (over: Partial<CreatePodFormValues>) => {
      const result = floored.safeParse(valid({ ...offer, ...over }));
      return result.success
        ? undefined
        : result.error.issues.find((issue) => issue.path[0] === 'venue_offer_rate')?.message;
    };
    expect(rateMessage({ venue_offer_rate: '150' })).toBe(
      'This venue takes at least ₹200 per guest — raise your offer to continue',
    );
    // At the floor, or above it, the offer goes through.
    expect(floored.safeParse(valid({ ...offer, venue_offer_rate: '200' })).success).toBe(true);
    expect(floored.safeParse(valid({ ...offer, venue_offer_rate: '350' })).success).toBe(true);
    // A blank amount still asks for one rather than quoting the floor.
    expect(rateMessage({ venue_offer_rate: '' })).toBe('Enter the amount you offer the venue');
    // Another basis the venue named no amount for is not held back.
    expect(
      floored.safeParse(valid({ ...offer, venue_offer_model: 'FLAT', venue_offer_rate: '50' }))
        .success,
    ).toBe(true);
    // A held slot sends no offer, so no floor is checked.
    expect(
      floored.safeParse(valid({ venue_offer_model: 'PER_GUEST', venue_offer_rate: '1' })).success,
    ).toBe(true);
  });

  it("still requires a Pod Request's held slot", () => {
    expect(
      issuesOf(
        valid({
          venue_slot_id: '',
          partner_request_id: 'req1',
          pod_end_date_time_text: futureEndText,
        }),
      ),
    ).toContain('venue_slot_id');
  });

  it('requires at least one "what this pod offers" entry', () => {
    expect(issuesOf(valid({ what_this_pod_offers: [] }))).toContain('what_this_pod_offers');
    expect(createPodSchema.safeParse(valid({ what_this_pod_offers: ['Coaching'] })).success).toBe(
      true,
    );
  });

  it('requires a venue space/capacity for physical pods (skipped for virtual)', () => {
    // Physical pod with a venue but neither a space nor a slot → the space error fires.
    expect(issuesOf(valid({ venue_space_label: '', venue_slot_id: '' }))).toContain(
      'venue_space_label',
    );
    // A pod already holding a slot (the club-admin edit) has its space booked.
    expect(issuesOf(valid({ venue_space_label: '' }))).not.toContain('venue_space_label');
    // Virtual pods never need a space.
    expect(createPodSchema.safeParse(valid(virtualPod)).success).toBe(true);
  });

  it('requires a valid meeting link, a listed platform and an end for virtual pods', () => {
    expect(issuesOf(valid({ ...virtualPod, meeting_url: '' }))).toContain('meeting_url');
    expect(issuesOf(valid({ ...virtualPod, meeting_url: 'nope' }))).toContain('meeting_url');
    expect(issuesOf(valid({ ...virtualPod, meeting_platform: 'Google meet' }))).toContain(
      'meeting_platform',
    );
    expect(issuesOf(valid({ ...virtualPod, pod_end_date_time_text: '' }))).toContain(
      'pod_end_date_time_text',
    );
    expect(createPodSchema.safeParse(valid(virtualPod)).success).toBe(true);
  });

  it('says a blank start is required, and asks the format only of typed text', () => {
    const messagesFor = (field: string, over: Partial<CreatePodFormValues>) => {
      const result = createPodSchema.safeParse(valid(over));
      return result.success
        ? []
        : result.error.issues.filter((i) => i.path[0] === field).map((i) => i.message);
    };
    expect(messagesFor('pod_date_time_text', { pod_date_time_text: '' })).toEqual([
      'Start date/time required',
    ]);
    expect(messagesFor('pod_date_time_text', { pod_date_time_text: '  ' })).toEqual([
      'Start date/time required',
    ]);
    const typed = messagesFor('pod_date_time_text', { pod_date_time_text: 'tomorrow' });
    expect(typed).toHaveLength(1);
    expect(typed[0]).toContain('Use the format');
    expect(messagesFor('pod_type', { pod_type: '' })).toContain('Select a pod type');
  });

  it('rejects past starts, ends before start, and bad numbers', () => {
    expect(issuesOf(valid({ pod_date_time_text: pastText }))).toContain('pod_date_time_text');
    expect(issuesOf(valid({ pod_end_date_time_text: pastText }))).toContain(
      'pod_end_date_time_text',
    );
    expect(issuesOf(valid({ pod_amount_text: 'abc' }))).toContain('pod_amount_text');
    expect(issuesOf(valid({ no_of_spots_text: '-2' }))).toContain('no_of_spots_text');
  });

  it('accepts only the FREE/PAID pair, FREE for a physical pod too', () => {
    const messagesFor = (over: Partial<CreatePodFormValues>) => {
      const result = createPodSchema.safeParse(valid(over));
      return result.success
        ? []
        : result.error.issues.filter((i) => i.path[0] === 'pod_type').map((i) => i.message);
    };
    // Retired types (and anything else) are no longer a valid choice.
    expect(messagesFor({ pod_type: 'NATIVE_FREE' })).toEqual(['Select Free or Paid']);
    // An unset type also trips the base `min(1)` rule, so assert on the family choice.
    expect(messagesFor({ pod_type: '' })).toContain('Select Free or Paid');
    // A physical pod may be free: `valid()` is physical, and nothing is raised.
    expect(valid({}).pod_mode).toBe('PHYSICAL');
    expect(messagesFor({ pod_type: 'FREE', pod_amount_text: '0' })).toEqual([]);
    expect(
      createPodSchema.safeParse(valid({ pod_type: 'FREE', pod_amount_text: '0', ...justified }))
        .success,
    ).toBe(true);
    // …but free still means ₹0.
    expect(issuesOf(valid({ pod_type: 'FREE', pod_amount_text: '250' }))).toContain(
      'pod_amount_text',
    );
    // Every legal combination raises nothing.
    expect(messagesFor({ pod_type: 'PAID' })).toEqual([]);
    expect(
      messagesFor({
        pod_type: 'FREE',
        pod_amount_text: '0',
        ...virtualPod,
      }),
    ).toEqual([]);
  });

  it('submits a free physical pod as FREE at ₹0 with its slot', () => {
    const input = buildCreatePodInput(valid({ pod_type: 'FREE', pod_amount_text: '0' }));
    expect(input).toMatchObject({
      pod_mode: 'PHYSICAL',
      pod_type: 'FREE',
      pod_amount: 0,
    });
    expect(input.venue_slot_id).toBeTruthy();
  });

  it('blocks a paid pod until the host enters a ticket price above ₹0', () => {
    // The field ships blank, so an untouched paid pod cannot be published.
    expect(blankCreatePodForm.pod_amount_text).toBe('');
    expect(issuesOf(valid({ pod_type: 'PAID', pod_amount_text: '' }))).toContain('pod_amount_text');
    expect(issuesOf(valid({ pod_type: 'PAID', pod_amount_text: ' ' }))).toContain(
      'pod_amount_text',
    );
    expect(issuesOf(valid({ pod_type: 'PAID', pod_amount_text: '0' }))).toContain(
      'pod_amount_text',
    );
    // A free pod is the only pod that may sit at ₹0.
    expect(
      createPodSchema.safeParse(
        valid({
          pod_type: 'FREE',
          pod_amount_text: '0',
          ...virtualPod,
          ...justified,
        }),
      ).success,
    ).toBe(true);
  });

  it('forces free pods to amount 0 and rejects an incomplete product row', () => {
    expect(issuesOf(valid({ pod_type: 'FREE', pod_amount_text: '100' }))).toContain(
      'pod_amount_text',
    );
    // Products are optional (the shop flag is derived from the rows), but a row
    // without a chosen product is an incomplete association.
    expect(issuesOf(valid({ products_enabled: true, product_requests: [] }))).toEqual([]);
    expect(issuesOf(valid({ product_requests: [{ product_id: '', quantity: 2 }] }))).toContain(
      'product_requests.0.product_id',
    );
    expect(
      createPodSchema.safeParse(
        valid({ products_enabled: true, product_requests: [{ product_id: 'p1', quantity: 2 }] }),
      ).success,
    ).toBe(true);
  });

  it('gates publishing on accepting the Organizer Terms', () => {
    expect(issuesOf(valid({ agreed_to_terms: false }))).toContain('agreed_to_terms');
    expect(createPodSchema.safeParse(valid({ agreed_to_terms: true })).success).toBe(true);
  });
});

describe('createPodSchema — free pods and free venues', () => {
  const messageOn = (values: CreatePodFormValues, field: string) => {
    const result = createPodSchema.safeParse(values);
    return result.success
      ? undefined
      : result.error.issues.find((i) => i.path[0] === field)?.message;
  };

  it('asks a free pod why it is free, for its details on Other, and for the policy', () => {
    const freePod = { pod_type: 'FREE', pod_amount_text: '0' };
    expect(messageOn(valid(freePod), 'free_reason')).toBe('Pick why this is free');
    expect(
      messageOn(valid({ ...freePod, free_reason: 'OTHER', free_accepted: true }), 'free_details'),
    ).toBe('Tell Duncit why this is free');
    expect(messageOn(valid({ ...freePod, free_reason: 'CAMPAIGN' }), 'free_accepted')).toBe(
      'Accept the policy for free pods and free venues to continue',
    );
    expect(
      issuesOf(
        valid({
          ...freePod,
          free_reason: 'OTHER',
          free_details: 'Launch week',
          free_accepted: true,
        }),
      ),
    ).toEqual([]);
  });

  it('takes a free venue offer with no amount, once it is justified', () => {
    expect(issuesOf(valid({ ...freeVenueOffer, ...justified }))).toEqual([]);
    const unjustified = issuesOf(valid(freeVenueOffer));
    expect(unjustified).toContain('free_reason');
    // Free names no amount, so none is asked for.
    expect(unjustified).not.toContain('venue_offer_rate');
    // …but a free venue still says what it needs from the venue.
    expect(issuesOf(valid({ ...freeVenueOffer, ...justified, venue_offer_offerings: '' }))).toEqual(
      ['venue_offer_offerings'],
    );
  });

  it('holds a free venue to a free pod: a paid ticket is refused at the type', () => {
    const paid = valid({
      ...freeVenueOffer,
      ...justified,
      pod_type: 'PAID',
      pod_amount_text: '500',
    });
    expect(issuesOf(paid)).toEqual(['pod_type']);
    expect(messageOn(paid, 'pod_type')).toBe('A free venue booking is for a free pod. Pick Free.');
    // A priced offer leaves the ticket to the host.
    expect(
      issuesOf(
        valid({
          ...freeVenueOffer,
          venue_offer_model: 'FLAT',
          venue_offer_rate: '900',
          pod_type: 'PAID',
          pod_amount_text: '500',
        }),
      ),
    ).toEqual([]);
  });

  it('asks nothing of a paid pod at a priced or held venue, whatever the hidden fields hold', () => {
    expect(issuesOf(valid({ free_reason: 'NOPE' }))).toEqual([]);
    // A held slot sends no offer, so a stale FREE model there is not a free venue.
    expect(issuesOf(valid({ venue_offer_model: 'FREE' }))).toEqual([]);
  });
});

describe('stepFieldsFor', () => {
  const free = ['free_reason', 'free_details', 'free_accepted'];
  const whereStep = STEP_FIELDS[1] ?? [];
  const moneyStep = STEP_FIELDS[2] ?? [];
  const detailsStep = STEP_FIELDS[3] ?? [];

  it('validates the justification on Money, which shows it', () => {
    // Beside a free venue offer…
    expect(stepFieldsFor(2, valid(freeVenueOffer))).toEqual([...moneyStep, ...free]);
    // …under a free pod…
    expect(stepFieldsFor(2, valid({ pod_type: 'FREE' }))).toEqual([...moneyStep, ...free]);
    // …and once only when both are free.
    expect(stepFieldsFor(2, valid({ ...freeVenueOffer, pod_type: 'FREE' }))).toEqual([
      ...moneyStep,
      ...free,
    ]);
  });

  it('asks Money for nothing extra when neither the venue nor the pod is free', () => {
    expect(stepFieldsFor(2, valid())).toEqual(moneyStep);
    // A held slot sends no offer, so a stale FREE model there is not a free venue.
    expect(stepFieldsFor(2, valid({ venue_offer_model: 'FREE' }))).toEqual(moneyStep);
    // Nor do the host's own venue or a Pod Request, whatever model is left behind.
    // On a paid ticket, so nothing else on the pod is free either.
    const leftOver = { ...freeVenueOffer, pod_type: valid().pod_type };
    const ownVenue = valid({ ...leftOver, venue_source: 'OWN' });
    const request = valid({ ...leftOver, partner_request_id: 'req-1' });
    expect(stepFieldsFor(2, ownVenue)).toEqual(moneyStep);
    expect(stepFieldsFor(2, request)).toEqual(moneyStep);
  });

  it('never blocks a step that does not draw the fields', () => {
    expect(stepFieldsFor(0, valid({ pod_type: 'FREE' }))).toEqual(STEP_FIELDS[0]);
    expect(stepFieldsFor(1, valid(freeVenueOffer))).toEqual(whereStep);
    expect(stepFieldsFor(3, valid({ ...freeVenueOffer, pod_type: 'FREE' }))).toEqual(detailsStep);
    expect(stepFieldsFor(9, valid())).toEqual([]);
  });
});

describe('buildCreatePodInput', () => {
  it('throws when the start text is unparsable (guarded by the schema in the UI)', () => {
    expect(() => buildCreatePodInput(valid({ pod_date_time_text: 'nope' }))).toThrow(
      /Invalid start/,
    );
  });

  it('maps a physical pod with hashtags, media, chips, products and charges', () => {
    const input = buildCreatePodInput(
      valid({
        pod_hashtag_text: '#weekend, #community fun',
        media_text: 'https://cdn/img.jpg\nhttps://cdn/clip.mp4\n',
        reel_url: 'https://cdn/reel.mp4',
        what_this_pod_offers: ['Snacks', 'Guided trail'],
        available_perks: ['Stickers'],
        products_enabled: true,
        product_requests: [{ product_id: 'p1', quantity: 3 }],
        place_charges: [{ label: 'Entry', amount: 50, note: '' }],
      }),
    );
    expect(input.pod_hashtag).toEqual(['weekend', 'community', 'fun']);
    expect(input.pod_images_and_videos).toEqual([
      { url: 'https://cdn/img.jpg', type: 'IMAGE' },
      { url: 'https://cdn/clip.mp4', type: 'VIDEO' },
    ]);
    expect(input.reel_url).toBe('https://cdn/reel.mp4');
    expect(input.what_this_pod_offers).toEqual(['Snacks', 'Guided trail']);
    expect(input.available_perks).toEqual(['Stickers']);
    expect(input.product_requests).toEqual([{ product_id: 'p1', quantity: 3 }]);
    expect(input.place_charges).toEqual([{ label: 'Entry', amount: 50, note: '' }]);
    expect(input.venue_id).toBe('venue-1');
    expect(input.venue_slot_id).toBe('slot-1');
    expect(input.location_id).toBe('l1');
    expect(input.meeting_url).toBeNull();
    expect(input.is_active).toBe(true);
    // An ordinary pod is not published against a Pod Request.
    expect(input.partner_request_id).toBeNull();
  });

  it('books a held slot by id and sends no offer beside it', () => {
    const input = buildCreatePodInput(valid({ pod_end_date_time_text: futureEndText }));
    expect(input.venue_slot_id).toBe('slot-1');
    expect(input.venue_offer).toBeNull();
    expect(input).not.toHaveProperty('venue_booking');
  });

  // One number: the pod's spots ARE the offer's guests, whatever the terms.
  it('sends the offer window, spots as guests, pets, space and terms when no slot is held', () => {
    const input = buildCreatePodInput(
      valid({
        venue_slot_id: '',
        pod_end_date_time_text: futureEndText,
        no_of_spots_text: '12',
        venue_booking_pets: true,
        venue_offer_model: 'PER_HOUR',
        venue_offer_rate: '800',
        venue_offer_offerings: '- A projector\n\n10 chairs ',
        venue_offer_note: '  Quiet corner, please ',
      }),
    );
    expect(input.venue_slot_id).toBeNull();
    // The points one per line (bullets and blanks dropped), the note trimmed.
    expect(input.venue_offer).toEqual({
      start_at: parseDateTimeText(futureText)?.toISOString(),
      end_at: parseDateTimeText(futureEndText)?.toISOString(),
      space_label: 'Main Hall',
      pax: 12,
      pets: true,
      model: 'PER_HOUR',
      rate: 800,
      offerings: ['A projector', '10 chairs'],
      note: 'Quiet corner, please',
    });
  });

  it('offers the whole venue as an empty space label', () => {
    const input = buildCreatePodInput(
      valid({
        venue_slot_id: '',
        venue_space_label: 'Whole venue',
        pod_end_date_time_text: futureEndText,
        venue_offer_model: 'FLAT',
        venue_offer_rate: '5000',
      }),
    );
    expect(input.venue_offer).toEqual(
      expect.objectContaining({ space_label: '', pets: false, model: 'FLAT', rate: 5000 }),
    );
  });

  it('sends no offer until a pricing option and an amount are both picked', () => {
    const base = { venue_slot_id: '', pod_end_date_time_text: futureEndText };
    expect(
      buildCreatePodInput(valid({ ...base, venue_offer_model: '', venue_offer_rate: '500' }))
        .venue_offer,
    ).toBeNull();
    expect(
      buildCreatePodInput(valid({ ...base, venue_offer_model: 'FLAT', venue_offer_rate: '' }))
        .venue_offer,
    ).toBeNull();
  });

  it('publishes a pod against its Pod Request when it was started from one', () => {
    expect(buildCreatePodInput(valid({ partner_request_id: 'req1' })).partner_request_id).toBe(
      'req1',
    );
  });

  it('round-trips the hidden Pod Request id through a draft', () => {
    const payload = serializeDraft(valid({ partner_request_id: 'req1' }), 2).payload;
    expect(hydrateDraft(payload).partner_request_id).toBe('req1');
    // A draft saved before the field existed resumes without one.
    expect(hydrateDraft(JSON.stringify({ pod_title: 'Old' })).partner_request_id).toBe('');
    // …and with an empty ask, from before offers carried one.
    expect(hydrateDraft(JSON.stringify({ pod_title: 'Old' }))).toEqual(
      expect.objectContaining({ venue_offer_offerings: '', venue_offer_note: '' }),
    );
  });

  it('round-trips a free justification through a draft, and starts old drafts without one', () => {
    const payload = serializeDraft(
      valid({
        pod_type: 'FREE',
        free_reason: 'OTHER',
        free_details: 'Launch',
        free_accepted: true,
      }),
      3,
    ).payload;
    expect(hydrateDraft(payload)).toEqual(
      expect.objectContaining({
        free_reason: 'OTHER',
        free_details: 'Launch',
        free_accepted: true,
      }),
    );
    expect(hydrateDraft(JSON.stringify({ pod_title: 'Old' }))).toEqual(
      expect.objectContaining({ free_reason: '', free_details: '', free_accepted: false }),
    );
  });

  it('derives the shop flag from the product rows and nulls virtual extras', () => {
    const input = buildCreatePodInput(
      valid({
        pod_mode: 'VIRTUAL',
        meeting_platform: '',
        meeting_url: 'https://meet.duncit.com/x',
        meeting_notes: '',
        products_enabled: false,
        product_requests: [{ product_id: 'p1', quantity: 3 }],
      }),
    );
    // The "Attach products" switch is gone: rows present means the shop is open.
    expect(input.products_enabled).toBe(true);
    expect(input.product_requests).toEqual([{ product_id: 'p1', quantity: 3 }]);
    // A stale draft that still says "enabled" with nothing attached publishes closed.
    expect(
      buildCreatePodInput(valid({ products_enabled: true, product_requests: [] })).products_enabled,
    ).toBe(false);
    expect(input.venue_id).toBeNull();
    expect(input.venue_slot_id).toBeNull();
    expect(input.venue_offer).toBeNull();
    expect(input.meeting_platform).toBeNull();
    expect(input.meeting_notes).toBeNull();
  });
});

describe('buildCreatePodInput fallbacks', () => {
  it('maps a free pod to ₹0 — the only pod allowed to carry no price', () => {
    const input = buildCreatePodInput(valid({ pod_type: 'FREE', pod_amount_text: '0' }));
    expect(input.pod_amount).toBe(0);
  });

  it("sends a free pod's justification, one line and accepted, and a paid pod none", () => {
    const input = buildCreatePodInput(
      valid({
        pod_type: 'FREE',
        pod_amount_text: '0',
        free_reason: 'OTHER',
        free_details: '  A  neighbourhood clean-up ',
        free_accepted: true,
      }),
    );
    expect(input.free_justification).toEqual({
      reason: 'OTHER',
      details: 'A neighbourhood clean-up',
      accepted: true,
    });
    expect(buildCreatePodInput(valid({ ...justified }))).not.toHaveProperty('free_justification');
    // Not accepted yet: nothing is sent, and the server refuses the free pod.
    expect(
      buildCreatePodInput(valid({ pod_type: 'FREE', free_reason: 'CAMPAIGN' })),
    ).not.toHaveProperty('free_justification');
  });

  it('offers a free venue at ₹0 with its reason, whatever amount was typed before', () => {
    const input = buildCreatePodInput(
      valid({ ...freeVenueOffer, ...justified, venue_offer_rate: '900' }),
    );
    expect(input.venue_offer).toEqual(
      expect.objectContaining({
        model: 'FREE',
        rate: 0,
        offerings: ['A projector'],
        free_justification: { reason: 'INITIATIVE', details: '', accepted: true },
      }),
    );
    // Its pod is free too, and says why on the same answer.
    expect(input).toMatchObject({ pod_type: 'FREE', pod_amount: 0 });
    expect(input.free_justification).toMatchObject({ reason: 'INITIATIVE', accepted: true });
  });

  // A free pod has no money terms: one typed while the pod was paid is not sent.
  it('drops payment terms for a free pod and keeps them for a paid one', () => {
    expect(
      buildCreatePodInput(
        valid({ pod_type: 'FREE', pod_amount_text: '0', payment_terms: 'No refunds' }),
      ).payment_terms,
    ).toBeNull();
    expect(
      buildCreatePodInput(
        valid({ pod_type: 'PAID', pod_amount_text: '300', payment_terms: 'No refunds' }),
      ).payment_terms,
    ).toBe('No refunds');
  });

  it('nulls an unset slot, location and reel (legacy drafts)', () => {
    const input = buildCreatePodInput(valid({ venue_slot_id: '', location_id: '' }));
    expect(input.venue_slot_id).toBeNull();
    expect(input.location_id).toBeNull();
    // No reel picked → the optional field travels as null, not ''.
    expect(input.reel_url).toBeNull();
  });
});

describe('minimum paid guests beside the offer', () => {
  // A paid pod for 20 spots offering the venue ₹5,000 for the window.
  const offering = (over: Partial<CreatePodFormValues> = {}) =>
    valid({
      venue_slot_id: '',
      pod_end_date_time_text: futureEndText,
      venue_offer_model: 'FLAT',
      venue_offer_rate: '5000',
      venue_offer_offerings: 'A projector',
      no_of_spots_text: '20',
      ...over,
    });
  const minIssues = (values: CreatePodFormValues, schema = createPodSchema) =>
    (schema.safeParse(values).error?.issues ?? [])
      .filter((issue) => issue.path[0] === 'min_paid_guests_text')
      .map((issue) => issue.message);

  it('is asked only of a paid pod on a priced offer', () => {
    expect(asksMinPaidGuests({ pod_type: 'PAID', venue_offer_model: 'FLAT' })).toBe(true);
    expect(asksMinPaidGuests({ pod_type: 'FREE', venue_offer_model: 'FLAT' })).toBe(false);
    expect(asksMinPaidGuests({ pod_type: 'PAID', venue_offer_model: 'FREE' })).toBe(false);
  });

  it("takes 1 up to the spots less the host's own seat", () => {
    expect(minIssues(offering({ min_paid_guests_text: '1' }))).toEqual([]);
    expect(minIssues(offering({ min_paid_guests_text: '19' }))).toEqual([]);
    expect(minIssues(offering({ min_paid_guests_text: '20' }))).toEqual([
      'Enter a whole number from 1 to 19',
    ]);
    expect(minIssues(offering({ min_paid_guests_text: '0' }))).toHaveLength(1);
  });

  it.each(['', '   '])('is required beside a priced offer (%j)', (typed) => {
    expect(minIssues(offering({ min_paid_guests_text: typed }))).toEqual([
      'Enter a whole number from 1 to 19',
    ]);
  });

  it("may stay empty at the host's own venue, where a number typed is still checked", () => {
    const ownVenue = makeCreatePodSchema(
      undefined,
      undefined,
      undefined,
      null,
      undefined,
      () => true,
    );
    expect(minIssues(offering(), ownVenue)).toEqual([]);
    expect(minIssues(offering({ min_paid_guests_text: '20' }), ownVenue)).toEqual([
      'Enter a whole number from 1 to 19',
    ]);
  });

  it('may stay empty while the pod sells no paid seat, but refuses any number then', () => {
    expect(minIssues(offering({ no_of_spots_text: '1' }))).toEqual([]);
    expect(minIssues(offering({ no_of_spots_text: '1', min_paid_guests_text: '1' }))).toEqual([
      'Enter a whole number from 1 to 0',
    ]);
  });

  it('is not checked for a free pod, which has no paid guests', () => {
    expect(
      minIssues(offering({ ...freeVenueOffer, ...justified, min_paid_guests_text: '99' })),
    ).toEqual([]);
  });

  it('is checked on the Money step', () => {
    expect(STEP_FIELDS.some((fields) => fields.includes('min_paid_guests_text'))).toBe(true);
  });

  it('is sent with the offer only when typed', () => {
    expect(buildCreatePodInput(offering({ min_paid_guests_text: ' 8 ' })).min_paid_guests).toBe(8);
    expect(buildCreatePodInput(offering())).not.toHaveProperty('min_paid_guests');
  });

  it('is never sent for a held slot, a virtual pod or a free pod', () => {
    const typed = { min_paid_guests_text: '8' };
    expect(buildCreatePodInput(valid(typed))).not.toHaveProperty('min_paid_guests');
    expect(buildCreatePodInput(valid({ ...virtualPod, ...typed }))).not.toHaveProperty(
      'min_paid_guests',
    );
    expect(
      buildCreatePodInput(offering({ ...freeVenueOffer, ...justified, ...typed })),
    ).not.toHaveProperty('min_paid_guests');
  });
});

describe('draft serialize/hydrate', () => {
  it('round-trips values and falls back to blank for invalid payloads', () => {
    const draft = serializeDraft(valid({ what_this_pod_offers: ['A'] }), 3);
    expect(draft.pod_title).toBe('Sunday community hike');
    expect(draft.step).toBe(3);
    expect(hydrateDraft(draft.payload).what_this_pod_offers).toEqual(['A']);
    expect(hydrateDraft('not-json')).toEqual(blankCreatePodForm);
  });

  it('stamps the four-step stepper on the payload, so the draft reopens on the step it was left on', () => {
    const draft = serializeDraft(valid(), 2);
    expect(JSON.parse(draft.payload)).toEqual(
      expect.objectContaining({ stepper: CREATE_POD_STEPPER_VERSION }),
    );
    // Money stays Money — the five-step remap is only for payloads without the stamp.
    expect(resumeCreatePodStep(draft.step, draft.payload)).toBe(2);
    expect(resumeCreatePodStep(2, JSON.stringify(valid()))).toBe(1);
  });

  it('coerces a retired pod type from an old draft onto the FREE/PAID pair', () => {
    const asDraft = (over: Record<string, unknown>) =>
      hydrateDraft(JSON.stringify({ ...blankCreatePodForm, ...over })).pod_type;
    // A physical pod may be free now, so its FREE survives the round trip; a
    // retired type still maps onto PAID.
    expect(asDraft({ pod_mode: 'PHYSICAL', pod_type: 'NATIVE_FREE' })).toBe('PAID');
    expect(asDraft({ pod_mode: 'PHYSICAL', pod_type: 'FREE' })).toBe('FREE');
    // A virtual pod keeps FREE and maps every retired paid type onto PAID.
    expect(asDraft({ pod_mode: 'VIRTUAL', pod_type: 'FREE' })).toBe('FREE');
    expect(asDraft({ pod_mode: 'VIRTUAL', pod_type: 'NATIVE_PAID' })).toBe('PAID');
  });
});

describe('a pod at the host’s own venue', () => {
  const own: Partial<CreatePodFormValues> = {
    venue_source: 'OWN',
    venue_id: '',
    venue_slot_id: '',
    venue_space_label: '',
    pod_end_date_time_text: futureEndText,
    own_venue_name: ' Chai Courtyard ',
    own_venue_address: '12 Lake Road, Pune',
    own_venue_images: 'https://cdn/one.jpg\nhttps://cdn/two.jpg\n',
  };

  it('asks for the venue’s details and an end, never for a Duncit venue booking', () => {
    const issues = issuesOf(
      valid({ ...own, own_venue_name: '', own_venue_address: '', pod_end_date_time_text: '' }),
    );
    expect(issues).toEqual(
      expect.arrayContaining(['own_venue_name', 'own_venue_address', 'pod_end_date_time_text']),
    );
    expect(issues).not.toContain('venue_id');
    expect(issuesOf(valid(own))).toEqual([]);
  });

  it('sends the typed venue and books nothing', () => {
    expect(buildCreatePodInput(valid(own))).toMatchObject({
      venue_id: null,
      venue_slot_id: null,
      venue_offer: null,
      host_venue: {
        name: 'Chai Courtyard',
        address: '12 Lake Road, Pune',
        landmark: '',
        google_place_id: null,
        image_urls: ['https://cdn/one.jpg', 'https://cdn/two.jpg'],
      },
    });
  });

  it.each([
    ['a picked Google place', 'place-1', 'place-1'],
    ['a typed address', null, ''],
  ])('fills the form back from a stored pod with %s', (_name, placeId, expected) => {
    const stored = {
      pod_title: 'Sunday hike',
      club_id: 'club-1',
      pod_mode: 'PHYSICAL',
      pod_description: 'A walk',
      pod_type: 'PAID',
      pod_hashtag: [],
      pod_images_and_videos: [],
      what_this_pod_offers: [],
      available_perks: [],
      product_requests: [],
      place_charges: [],
      host_venue: {
        name: 'Chai Courtyard',
        address: '12 Lake Road',
        landmark: 'Near the park',
        google_place_id: placeId,
        image_urls: ['https://cdn/one.jpg', 'https://cdn/two.jpg'],
      },
    } as unknown as Parameters<typeof podToCreatePodForm>[0];

    expect(podToCreatePodForm(stored, 'dd/MM/yyyy HH:mm')).toMatchObject({
      venue_source: 'OWN',
      own_venue_name: 'Chai Courtyard',
      own_venue_address: '12 Lake Road',
      own_venue_landmark: 'Near the park',
      own_venue_place_id: expected,
      own_venue_images: 'https://cdn/one.jpg\nhttps://cdn/two.jpg',
    });
  });
});
