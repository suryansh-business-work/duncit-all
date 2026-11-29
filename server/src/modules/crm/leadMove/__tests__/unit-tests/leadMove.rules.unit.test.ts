import { Types } from 'mongoose';
import { buildMovedLead, displayOf, isBlank, labelOf, moveNote, moveProblem, statusFor, type MoveContext } from '../../leadMove.rules';

/**
 * How a lead of one type becomes a lead of another: what is copied, what
 * follows its equivalent, what lands in the notes, and what the status becomes.
 */

const HOST_PATHS = new Set([
  'host_name',
  'organization_name',
  'city',
  'area',
  'contacts',
  'website',
  'instagram_link',
  'tags',
  'lead_status',
  'priority',
  'notes',
  'profile_photo_url',
  'community_size',
  'category_ids',
  'created_at',
  'created_by',
]);
const VENUE_PATHS = new Set(['venue_name', 'city', 'area', 'full_address', 'remarks', 'logo_url', 'lead_status', 'contacts', 'linked_host_ids', 'created_at']);

const movedAt = new Date('2026-11-29T10:00:00.000Z');
const context = (over: Partial<MoveContext> = {}): MoveContext => ({
  from: 'VENUE_LEAD',
  to: 'HOST_LEAD',
  hasPath: (path) => HOST_PATHS.has(path),
  movedAt,
  actorName: 'Meera Manager',
  reason: '',
  names: {},
  linkedVenueNames: [],
  leftBehind: [],
  ...over,
});

describe('isBlank', () => {
  it('treats unset, empty, false and empty-object values as nothing to keep', () => {
    for (const blank of [null, undefined, false, '', '   ', [], {}, new Date('nope')]) expect(isBlank(blank)).toBe(true);
  });

  it('keeps zero, true, text, ids, dates and filled lists', () => {
    for (const kept of [0, true, 'x', new Types.ObjectId(), new Date(), ['a'], { a: 1 }]) expect(isBlank(kept)).toBe(false);
  });
});

describe('labelOf and displayOf', () => {
  it('words a field name, with real names for id fields', () => {
    expect(labelOf('capacity_min')).toBe('Capacity min');
    expect(labelOf('linked_host_ids')).toBe('Linked host leads');
    expect(labelOf('sub_category_ids')).toBe('Sub-categories');
  });

  it('shows dates, lists, yes, ids and objects as one readable line', () => {
    const id = new Types.ObjectId();
    expect(displayOf('preferred_event_date', new Date('2026-12-05T18:30:00.000Z'), {})).toBe('2026-12-05');
    expect(displayOf('amenities', ['Parking', 'Wi-Fi'], {})).toBe('Parking, Wi-Fi');
    expect(displayOf('invoice_available', true, {})).toBe('Yes');
    expect(displayOf('capacity_max', 120, {})).toBe('120');
    expect(displayOf('category_ids', [id, 'unknown'], { [String(id)]: 'Pottery' })).toBe('Pottery, unknown');
    expect(displayOf('super_category_id', id, {})).toBe(String(id));
    expect(displayOf('dynamic_values', { budget: 5000 }, {})).toBe('{"budget":5000}');
  });
});

describe('statusFor', () => {
  it('keeps a status the target type has', () => {
    expect(statusFor('VENUE_LEAD', 'Negotiation')).toBe('Negotiation');
    expect(statusFor('HOST_LEAD', 'Qualified')).toBe('Qualified');
  });

  it('steps back to the nearest earlier stage the target type has, else the first', () => {
    expect(statusFor('VENUE_LEAD', 'Qualified')).toBe('Contacted');
    expect(statusFor('VENUE_LEAD', 'Archived')).toBe('New');
    expect(statusFor('CREATOR_LEAD', undefined)).toBe('New');
  });
});

describe('moveProblem', () => {
  it('refuses a venue lead without a city and nothing else', () => {
    expect(moveProblem('VENUE_LEAD', { city: '  ' })).toBe('A venue lead needs a city. Add the city to this lead, then move it.');
    expect(moveProblem('VENUE_LEAD', { city: 'Pune' })).toBeNull();
    expect(moveProblem('COMMUNITY_LEAD', {})).toBeNull();
  });
});

describe('buildMovedLead', () => {
  const id = new Types.ObjectId();
  const created = new Date('2026-01-02T03:04:05.000Z');
  const venue = {
    _id: id,
    __v: 3,
    venue_name: 'Clay Studio',
    city: 'Pune',
    area: 'Baner',
    full_address: '12 Lane, Baner',
    capacity_min: 20,
    amenities: ['Parking'],
    gst_applicable: false,
    logo_url: 'https://cdn.example.com/logo.png',
    remarks: 'Called once',
    lead_status: 'Follow-up',
    priority: 'High',
    tags: ['pottery'],
    contacts: [{ name: 'Asha', mobile_number: '9876543210' }],
    quality: { score: 72 },
    created_at: created,
    created_by: 'u-creator',
    updated_at: new Date('2026-02-01'),
    updated_by: 'u-editor',
  };

  it('copies what both types have under the same id, follows equivalents and keeps who created it when', () => {
    const { doc } = buildMovedLead(venue, context());
    expect(doc).toMatchObject({
      _id: id,
      host_name: 'Clay Studio',
      city: 'Pune',
      area: 'Baner',
      profile_photo_url: 'https://cdn.example.com/logo.png',
      lead_status: 'Follow-up',
      priority: 'High',
      tags: ['pottery'],
      contacts: [{ name: 'Asha', mobile_number: '9876543210' }],
      created_at: created,
      created_by: 'u-creator',
      updated_at: movedAt,
    });
    for (const key of ['__v', 'quality', 'updated_by', 'venue_name', 'remarks', 'logo_url', 'capacity_min', 'gst_applicable']) expect(doc).not.toHaveProperty(key);
  });

  it('writes what the target has no place for into the notes, after the notes the lead already had', () => {
    const { doc, carried } = buildMovedLead(venue, context({ reason: 'They host workshops' }));
    expect(carried).toEqual(['Full address', 'Capacity min', 'Amenities']);
    expect(doc.notes).toBe(
      [
        'Called once',
        '',
        'Moved from Venue lead to Host lead on 2026-11-29 by Meera Manager.',
        'Reason: They host workshops',
        'Venue lead fields kept here:',
        '- Full address: 12 Lane, Baner',
        '- Capacity min: 20',
        '- Amenities: Parking',
      ].join('\n')
    );
  });

  it('turns a qualified host into a contacted venue, derives the address and says what changed', () => {
    const host = { _id: id, host_name: 'Run Club', city: 'Pune', area: 'Aundh', lead_status: 'Qualified', profile_photo_url: 'https://cdn.example.com/p.png', community_size: 300 };
    const { doc, carried } = buildMovedLead(host, context({ from: 'HOST_LEAD', to: 'VENUE_LEAD', hasPath: (path) => VENUE_PATHS.has(path), actorName: '' }));
    expect(doc).toMatchObject({ venue_name: 'Run Club', lead_status: 'Contacted', full_address: 'Aundh, Pune', logo_url: 'https://cdn.example.com/p.png', created_at: movedAt, created_by: null });
    expect(carried).toEqual(['Community size']);
    expect(doc.remarks).toBe(
      ['Moved from Host lead to Venue lead on 2026-11-29.', 'Status was Qualified.', 'Host lead fields kept here:', '- Community size: 300'].join('\n')
    );
  });

  it('reads equivalents the other way too, and starts a lead without a status as New', () => {
    const community = { _id: id, community_name: 'Readers', city: 'Pune', member_count: 80 };
    const { doc } = buildMovedLead(community, context({ from: 'COMMUNITY_LEAD', to: 'HOST_LEAD' }));
    expect(doc).toMatchObject({ host_name: 'Readers', community_size: 80, lead_status: 'New' });
    expect(doc).not.toHaveProperty('member_count');
  });

  it('names the categories and linked hosts it could not keep', () => {
    const cat = new Types.ObjectId();
    const host = new Types.ObjectId();
    const { doc } = buildMovedLead(
      { _id: id, venue_name: 'Arena', city: 'Pune', category_ids: [cat], linked_host_ids: [host] },
      context({ to: 'CREATOR_LEAD', hasPath: (path) => path === 'city' || path === 'notes', names: { [String(cat)]: 'Sports', [String(host)]: 'Run Club' } })
    );
    expect(doc.creator_name).toBe('Arena');
    expect(doc.notes).toContain('- Categories: Sports');
    expect(doc.notes).toContain('- Linked host leads: Run Club');
  });
});

describe('moveNote', () => {
  it('adds the venues it was linked to and the records a move back would bring back', () => {
    const note = moveNote('HOST_LEAD', 'COMMUNITY_LEAD', [], {
      movedAt,
      actorName: 'Ravi',
      reason: '',
      names: {},
      linkedVenueNames: ['Arena', 'Hall'],
      leftBehind: ['website pages (2)', 'survey answers (1)'],
      statusWas: null,
    });
    expect(note).toBe(
      [
        'Moved from Host lead to Community lead on 2026-11-29 by Ravi.',
        'Was linked to venue leads: Arena, Hall.',
        'Not shown on a community lead: website pages (2), survey answers (1). They come back if it is moved back.',
      ].join('\n')
    );
  });
});
