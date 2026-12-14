import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, waitFor } from '@testing-library/react';
import { venueToValues } from '../../../src/venues/editor/mappers';
import { blankVenueValues } from '../../../src/venues/editor/types';
import {
  ADMIN_CREATE_VENUE,
  ADMIN_UPDATE_VENUE,
  SET_VENUE_DEDUCTIONS,
  SET_VENUE_HOST_REQUEST_LIMIT,
  SET_VENUE_PRICING_INCLUSION,
  UPDATE_VENUE_SETTINGS,
} from '../../../src/venues/editor/queries';
import { venueRecord } from '../../fixtures';
import { BOTH_INCLUDED } from '../../pricing-defaults';
import {
  CATAN_TRIPLE,
  QUIZ_TRIPLE,
  VENUE_ID,
  calls,
  configMock,
  detailMock,
  loadedEdit,
  mount,
  ops,
  sent,
  venueRef,
  write,
  writeMocks,
} from './useVenueEditor.kit';

/**
 * Saving one venue: one press of Save is up to five writes, and which of them
 * go depends on who is signed in and on what moved.
 */
const session = vi.hoisted(() => ({ roles: ['SUPER_ADMIN'] as string[] }));

vi.mock('@duncit/user-context', () => ({
  useUserData: () => ({ user: { roles: session.roles } }),
}));

beforeEach(() => {
  calls.log.length = 0;
  session.roles = ['SUPER_ADMIN'];
});

/** The fixture stores GST to follow and the commission on top; this flips both. */
const ON_TOP_GST_FOLLOW_COMMISSION = {
  venue_gst_inclusive: { follow: false, included: false },
  venue_commission_inclusive: { follow: true, included: true },
};

describe('useVenueEditor / saving the pricing switches', () => {
  it('writes the switches beside the commission, each one that moved and nothing else', async () => {
    const { result } = await loadedEdit(writeMocks());

    await act(async () => {
      await result.current.editor.submit({
        ...venueToValues(venueRecord, BOTH_INCLUDED),
        pricing_inclusion: ON_TOP_GST_FOLLOW_COMMISSION,
      });
    });

    // Neither the share nor the commission moved, so neither is written again.
    expect(ops()).toEqual(['update', 'settings', 'pricing']);
    // GST stops following (false = on top); the commission goes back to following (null).
    expect(sent('pricing')).toEqual({
      venue_doc_id: VENUE_ID,
      input: { venue_gst_inclusive: false, venue_commission_inclusive: null },
    });
    expect(result.current.editor.saveError).toBeNull();
  });

  it('sends only the switch that moved, so the other one is left as it is on the server', async () => {
    const { result } = await loadedEdit(writeMocks());
    const values = venueToValues(venueRecord, BOTH_INCLUDED);

    await act(async () => {
      await result.current.editor.submit({
        ...values,
        pricing_inclusion: { ...values.pricing_inclusion, venue_gst_inclusive: { follow: false, included: true } },
      });
    });

    expect(sent('pricing')).toEqual({ venue_doc_id: VENUE_ID, input: { venue_gst_inclusive: true } });
  });

  it('stays on the page with the server message when the switches are refused', async () => {
    const { result } = await loadedEdit([
      ...writeMocks().filter((mock) => mock.request.query !== SET_VENUE_PRICING_INCLUSION),
      write('pricing', SET_VENUE_PRICING_INCLUSION, {}, new Error('Not allowed to change this venue')),
    ]);

    await act(async () => {
      await result.current.editor.submit({
        ...venueToValues(venueRecord, BOTH_INCLUDED),
        pricing_inclusion: ON_TOP_GST_FOLLOW_COMMISSION,
      });
    });

    expect(result.current.editor.saveError).toBe('Not allowed to change this venue');
    expect(result.current.location.pathname).toBe(`/venues/${VENUE_ID}/edit`);
  });

  it('writes a switch staff set while registering a venue, once it has an id', async () => {
    const { result } = mount('/venues/new', '', [
      configMock(),
      write('create', ADMIN_CREATE_VENUE, { adminCreateVenue: { ...venueRef('venue-new'), status: 'DRAFT' } }),
      write('settings', UPDATE_VENUE_SETTINGS, { updateVenueSettings: venueRef('venue-new') }),
      write('deductions', SET_VENUE_DEDUCTIONS, { setVenueDeductions: venueRef('venue-new') }),
      write('pricing', SET_VENUE_PRICING_INCLUSION, {
        setVenuePricingInclusion: { ...venueRef('venue-new'), venue_gst_inclusive: null, venue_commission_inclusive: true },
      }),
    ]);

    await act(async () => {
      await result.current.editor.submit({
        ...blankVenueValues,
        owner_user_id: 'user-77',
        venue_name: 'New Loft',
        pricing_inclusion: {
          venue_gst_inclusive: { follow: true, included: true },
          venue_commission_inclusive: { follow: false, included: true },
        },
      });
    });

    expect(ops()).toEqual(['create', 'settings', 'deductions', 'pricing']);
    expect(sent('pricing')).toEqual({ venue_doc_id: 'venue-new', input: { venue_commission_inclusive: true } });
  });
});

describe('useVenueEditor / saving an existing venue', () => {
  it('sends every category and the derived total, then the settings and the percentages', async () => {
    const { result } = await loadedEdit(writeMocks());

    await act(async () => {
      await result.current.editor.submit({ ...venueToValues(venueRecord), capacity: 999, venue_commission_pct: '0' });
    });

    // Neither the live switch nor the request limit moved, so neither is written.
    expect(ops()).toEqual(['update', 'settings', 'deductions']);
    const update = sent('update') as { step1: Record<string, unknown>; status: string; venue_doc_id: string };
    expect(update.venue_doc_id).toBe(VENUE_ID);
    expect(update.status).toBe('APPROVED');
    expect(update.step1.venue_categories).toEqual([CATAN_TRIPLE, QUIZ_TRIPLE]);
    expect(update.step1).not.toHaveProperty('venue_category');
    // 40 + 20 from the named spaces, never the stale scalar.
    expect(update.step1.capacity).toBe(60);
    // Staff set the switch, the discount and the GST — never the owner's Razorpay link, so it is left as it is.
    expect(update.step1.food_ordering).toEqual({ enabled: true, discount_pct: 10, tax_override: false });
    expect(update.step1.food_ordering).not.toHaveProperty('razorpay_integration_id');
    expect(sent('deductions')).toEqual({ venue_doc_id: VENUE_ID, venue_share_pct: 30, venue_commission_pct: 0, exact: true });
    expect(result.current.location.pathname).toBe(`/venues/${VENUE_ID}`);
    expect(result.current.editor.saveError).toBeNull();
    expect(result.current.editor.busy).toBe(false);
  });

  it('clears the venue commission with null when the field is emptied', async () => {
    const { result } = await loadedEdit(writeMocks());

    await act(async () => {
      await result.current.editor.submit({ ...venueToValues(venueRecord), venue_commission_pct: '' });
    });

    expect(sent('deductions')).toEqual({ venue_doc_id: VENUE_ID, venue_share_pct: 30, venue_commission_pct: null, exact: true });
  });

  it('leaves the deductions alone for a venue on the default rate when neither figure moved', async () => {
    const onDefault = { ...venueRecord, venue_commission_override: null };
    const { result } = mount(`/venues/${VENUE_ID}/edit`, VENUE_ID, [detailMock(onDefault), configMock(), ...writeMocks()]);
    await waitFor(() => expect(result.current.editor.venue).not.toBeNull());

    await act(async () => {
      await result.current.editor.submit(venueToValues(onDefault));
    });

    expect(ops()).toEqual(['update', 'settings']);
  });

  it('writes the live switch and the request limit only when they moved', async () => {
    const { result } = await loadedEdit(writeMocks());

    await act(async () => {
      await result.current.editor.submit({
        ...venueToValues(venueRecord),
        is_active: false,
        host_requests_limit_override: '4',
      });
    });

    expect(ops()).toEqual(['update', 'settings', 'active', 'limit']);
    expect(sent('active')).toEqual({ venue_doc_id: VENUE_ID, active: false });
    expect(sent('limit')).toEqual({ venue_doc_id: VENUE_ID, limit: 4 });
  });

  it('writes details only, with no status, for a viewer who may not govern', async () => {
    session.roles = ['ALL_VENUES_ACCESS'];
    const { result } = await loadedEdit(writeMocks());

    await act(async () => {
      await result.current.editor.submit({
        ...venueToValues(venueRecord),
        status: 'REJECTED',
        is_active: false,
        // A moved pricing switch is governance too: it is not sent either.
        pricing_inclusion: ON_TOP_GST_FOLLOW_COMMISSION,
      });
    });

    expect(result.current.editor.canGovern).toBe(false);
    expect(ops()).toEqual(['update', 'settings']);
    expect(sent('update').status).toBeUndefined();
  });

  it('stays on the page with the server message when the write fails', async () => {
    const { result } = await loadedEdit([
      write('update', ADMIN_UPDATE_VENUE, {}, new Error('Select a valid sub category under the chosen category')),
    ]);

    await act(async () => {
      await result.current.editor.submit(venueToValues(venueRecord));
    });

    expect(result.current.editor.saveError).toBe('Select a valid sub category under the chosen category');
    expect(result.current.location.pathname).toBe(`/venues/${VENUE_ID}/edit`);
    expect(result.current.editor.busy).toBe(false);
  });
});

describe('useVenueEditor / registering a venue', () => {
  const draft = () => ({
    ...venueToValues(venueRecord),
    id: '',
    owner_user_id: 'user-77',
    // A new venue follows Finance's default for both switches unless staff set one.
    pricing_inclusion: blankVenueValues.pricing_inclusion,
  });

  it('creates it under the picked owner with its categories, submitted when the status says so', async () => {
    const { result } = mount('/venues/new', '', [
      configMock(),
      write('create', ADMIN_CREATE_VENUE, { adminCreateVenue: { ...venueRef('venue-new'), status: 'SUBMITTED' } }),
      write('settings', UPDATE_VENUE_SETTINGS, { updateVenueSettings: venueRef('venue-new') }),
      write('deductions', SET_VENUE_DEDUCTIONS, { setVenueDeductions: venueRef('venue-new') }),
      write('limit', SET_VENUE_HOST_REQUEST_LIMIT, {
        setVenueHostRequestLimit: { ...venueRef('venue-new'), host_requests_limit_override: 25 },
      }),
    ]);

    await act(async () => {
      await result.current.editor.submit({ ...draft(), status: 'SUBMITTED' });
    });

    // A new venue has no stored limit, so the typed 25 is a move and is written.
    expect(ops()).toEqual(['create', 'settings', 'deductions', 'limit']);
    const create = sent('create') as { step1: Record<string, unknown>; owner_user_id: string; submit: boolean };
    expect(create.owner_user_id).toBe('user-77');
    expect(create.submit).toBe(true);
    expect(create.step1.venue_categories).toEqual([CATAN_TRIPLE, QUIZ_TRIPLE]);
    expect(sent('settings').venue_doc_id).toBe('venue-new');
    expect(result.current.location.pathname).toBe('/venues/venue-new');
  });

  it('leaves a draft unsubmitted, and sends an empty list for a venue with no category yet', async () => {
    const { result } = mount('/venues/new', '', [
      configMock(),
      write('create', ADMIN_CREATE_VENUE, { adminCreateVenue: { ...venueRef('venue-new'), status: 'DRAFT' } }),
      write('settings', UPDATE_VENUE_SETTINGS, { updateVenueSettings: venueRef('venue-new') }),
      write('deductions', SET_VENUE_DEDUCTIONS, { setVenueDeductions: venueRef('venue-new') }),
    ]);

    await act(async () => {
      await result.current.editor.submit({
        ...draft(),
        status: 'DRAFT',
        categories: [],
        host_requests_limit_override: '',
      });
    });

    const create = sent('create') as { step1: Record<string, unknown>; submit: boolean };
    expect(create.submit).toBe(false);
    expect(create.step1.venue_categories).toEqual([]);
    expect(ops()).toEqual(['create', 'settings', 'deductions']);
  });

  it('refuses to go on when the server answers without an id', async () => {
    const { result } = mount('/venues/new', '', [
      configMock(),
      write('create', ADMIN_CREATE_VENUE, { adminCreateVenue: null }),
    ]);

    await act(async () => {
      await result.current.editor.submit({ ...blankVenueValues, owner_user_id: 'user-77' });
    });

    expect(result.current.editor.saveError).toBe('The venue was not saved — no id came back.');
    expect(ops()).toEqual(['create']);
    expect(result.current.location.pathname).toBe('/venues/new');
  });
});
