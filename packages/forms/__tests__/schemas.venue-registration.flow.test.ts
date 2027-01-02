/** The order a venue application is saved in — the same on the web and on the phone. */
import { describe, expect, it, vi } from 'vitest';
import {
  approvedSectionFields,
  blankRegisterVenueValues,
  categoryLimitOf,
  makeVenueRegistrationSchema,
  saveApprovedVenueSection,
  saveVenueSection,
  sectionAfter,
  sectionsForMode,
  NO_CATEGORY_LIMIT,
  submitVenueRegistration,
  taxDocTypesOf,
  venueSectionStates,
  type RegisterVenueValues,
  type VenueRegistrationApi,
  type VenueRegistrationConfig,
} from '../src/schemas';
import { t } from './venue-registration.words';

const values: RegisterVenueValues = {
  ...blankRegisterVenueValues,
  venue_name: 'Cafe Mocha',
  documents: [{ type: 'PAN Card', url: 'https://cdn.example.com/pan.pdf' }],
  owner_name: 'Asha Rao',
  payout_method: 'UPI',
  upi_id: 'asha@okaxis',
};

function server(over: Partial<VenueRegistrationApi> = {}) {
  const calls: { step: string; venueId: string | null; input?: unknown }[] = [];
  const api: VenueRegistrationApi = {
    saveDetails: async (input, venueId) => {
      calls.push({ step: 'details', venueId, input });
      return 'v1';
    },
    saveDocuments: async (input, venueId) => calls.push({ step: 'documents', venueId, input }),
    saveOwner: async (input, venueId) => calls.push({ step: 'owner', venueId, input }),
    submit: async (venueId) => {
      calls.push({ step: 'submit', venueId });
      return venueId;
    },
    updateApproved: async (input, venueId) => calls.push({ step: 'approved', venueId, input }),
    ...over,
  };
  return { api, calls, steps: () => calls.map((call) => call.step) };
}

const save = (venueId: string | null, onVenueId = vi.fn()) => ({ values, venueId, accountEmail: 'asha@duncit.com', onVenueId });

describe('saveVenueSection', () => {
  it('stores the details and hands the new venue’s id over', async () => {
    const { api, calls } = server();
    const onVenueId = vi.fn();
    await saveVenueSection(api, 'details', save(null, onVenueId));
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ step: 'details', venueId: null, input: { venue_name: 'Cafe Mocha' } });
    expect(onVenueId).toHaveBeenCalledWith('v1');
  });

  it('saves a new venue’s details first, then its documents on the venue that made', async () => {
    const { api, calls, steps } = server();
    await saveVenueSection(api, 'documents', save(null));
    expect(steps()).toEqual(['details', 'documents']);
    expect(calls[1]).toMatchObject({ venueId: 'v1', input: { documents: values.documents } });
  });

  it('saves only the owner of a venue that already exists, under the account’s email', async () => {
    const { api, calls, steps } = server();
    await saveVenueSection(api, 'owner', save('v7'));
    expect(steps()).toEqual(['owner']);
    expect(calls[0]).toMatchObject({ venueId: 'v7', input: { owner_email: 'asha@duncit.com', bank_account: { upi_id: 'asha@okaxis' } } });
  });

  it('keeps the new venue when the step after its details fails', async () => {
    const { api } = server({ saveDocuments: () => Promise.reject(new Error('File is not a PDF')) });
    const onVenueId = vi.fn();
    await expect(saveVenueSection(api, 'documents', save(null, onVenueId))).rejects.toThrow('File is not a PDF');
    expect(onVenueId).toHaveBeenCalledWith('v1');
  });
});

describe('submitVenueRegistration', () => {
  it('stores every step in order, then submits', async () => {
    const { api, steps } = server();
    expect(await submitVenueRegistration(api, save(null))).toBe('v1');
    expect(steps()).toEqual(['details', 'documents', 'owner', 'submit']);
  });

  it('falls back to the id it had when the server names none', async () => {
    const onVenueId = vi.fn();
    const { api, calls } = server({ saveDetails: async () => null, submit: async () => undefined });
    expect(await submitVenueRegistration(api, save('v7', onVenueId))).toBe('v7');
    expect(calls.map((call) => call.venueId)).toEqual(['v7', 'v7']);
    expect(onVenueId).not.toHaveBeenCalled();
  });
});

describe('an approved venue', () => {
  it('sends only the documents added since approval', async () => {
    const { api, calls } = server();
    const documents = [...values.documents, { type: 'Fire NOC', url: 'https://cdn.example.com/noc.pdf' }];
    await saveApprovedVenueSection(api, 'documents', { values: { ...values, documents }, venueId: 'v7', originalDocCount: 1 });
    expect(calls).toEqual([
      { step: 'approved', venueId: 'v7', input: { add_documents: [{ type: 'Fire NOC', url: 'https://cdn.example.com/noc.pdf' }] } },
    ]);
  });

  it('is never held back by the fields approval locked', () => {
    // The tax declaration stays open after approval; the ids and the categories do not.
    expect(approvedSectionFields('documents')).toEqual([
      'documents',
      'tax_scheme',
      'tax_category',
      'room_tariff',
      'specified_premises_opted_in',
    ]);
    expect(approvedSectionFields('details')).not.toContain('venue_categories');
  });

  it('has no Review & Submit', () => {
    expect(sectionsForMode('edit-approved').map((section) => section.key)).toEqual(['details', 'documents', 'owner', 'payout']);
    expect(sectionsForMode('register').at(-1)?.key).toBe('review');
  });
});

describe('sections', () => {
  it('walks on to the next one and stops at the last', () => {
    expect(sectionAfter('details')).toBe('documents');
    expect(sectionAfter('payout')).toBe('review');
    expect(sectionAfter('review')).toBeUndefined();
  });

  it('names every section and its hint in words an owner reads', () => {
    for (const section of sectionsForMode('register')) {
      expect(t(section.labelKey)).not.toBe(section.labelKey);
      expect(t(section.hintKey)).not.toBe(section.hintKey);
    }
  });

  it('marks what is left to fix, and nothing Venue Options sets up', () => {
    const states = venueSectionStates(makeVenueRegistrationSchema(t), { ...values, account_holder_name: 'Asha Rao' });
    expect(states).toEqual({
      details: 'incomplete',
      'type-capacity': 'complete',
      food: 'complete',
      amenities: 'complete',
      documents: 'complete',
      owner: 'incomplete',
      payout: 'complete',
    });
  });
});

describe('what the server’s settings decide', () => {
  const config: VenueRegistrationConfig = {
    venue_types: [],
    doc_types: [],
    gstin_doc_type: 'GST Certificate',
    pan_doc_type: 'PAN Card',
    capacity_item_limit: 50,
    amenities: [],
    facilities: [],
    security: [],
    food_diets: [],
    food_spice_levels: [],
  };

  it('asks for the proof document the server names while a tax id is switched on', () => {
    const schema = makeVenueRegistrationSchema(t, taxDocTypesOf(config));
    const messagesOf = (over: Partial<RegisterVenueValues>, path: string) =>
      (schema.safeParse({ ...values, ...over }).error?.issues ?? [])
        .filter((issue) => issue.path[0] === path)
        .map((issue) => issue.message);
    const gst = { has_gstin: true, gstin: '22ABCDE1234F1Z5' };
    expect(messagesOf(gst, 'has_gstin')).toEqual(['Upload the GST Certificate — it is required while this switch is on.']);
    const documents = [...values.documents, { type: 'GST Certificate', url: 'https://cdn.example.com/gst.pdf' }];
    expect(messagesOf({ ...gst, documents }, 'has_gstin')).toEqual([]);
    expect(messagesOf({ has_pan: true, pan: 'ABCDE1234F' }, 'has_pan')).toEqual([]);
  });

  it('caps the categories at the server’s number, and at none until it answers', () => {
    expect(categoryLimitOf({ category_limit: 3 })).toBe(3);
    expect(categoryLimitOf({})).toBe(NO_CATEGORY_LIMIT);
  });

  it('marks every section complete once nothing is left to fix', () => {
    const passes = { safeParse: () => ({ success: true }) } as unknown as ReturnType<typeof makeVenueRegistrationSchema>;
    expect(new Set(Object.values(venueSectionStates(passes, values)))).toEqual(new Set(['complete']));
  });
});
