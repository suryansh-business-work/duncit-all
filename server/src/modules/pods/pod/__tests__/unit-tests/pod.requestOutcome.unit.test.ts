import { requestOutcomeOf } from '../../pod.requestOutcome';

const start_at = new Date('2027-02-01T10:00:00.000Z');
const end_at = new Date('2027-02-01T12:00:00.000Z');
const at = new Date('2027-01-20T08:00:00.000Z');

describe('requestOutcomeOf', () => {
  it('names who closed the request and keeps what was asked', () => {
    const offer = { model: 'FLAT', rate: 900, pets: true, offerings: ['Projector'], note: 'Ground floor' };
    const slot = { start_at, end_at, space_label: 'Hall A', offer };

    const record = requestOutcomeOf(slot, 'VENUE_OWNER', at);

    expect(record).toEqual({ kind: 'REJECTED', at, start_at, end_at, space_label: 'Hall A', terms: offer });
    // A copy: the slot is deleted after this, and its arrays must not be shared.
    expect(record.terms?.offerings).not.toBe(offer.offerings);
    expect(requestOutcomeOf(slot, 'SYSTEM', at).kind).toBe('EXPIRED');
    expect(requestOutcomeOf(slot, 'HOST', at).kind).toBe('HOST_REJECTED');
  });

  it('fills the blanks of a sparse offer and stamps the time itself', () => {
    const before = Date.now();
    const record = requestOutcomeOf(
      { start_at, end_at, space_label: null, offer: { model: 'PER_GUEST', rate: 500, pets: null, offerings: null, note: null } },
      'VENUE_OWNER'
    );

    expect(record.space_label).toBe('');
    expect(record.terms).toEqual({ model: 'PER_GUEST', rate: 500, pets: false, offerings: [], note: '' });
    expect(record.at.getTime()).toBeGreaterThanOrEqual(before);
  });

  it('keeps no terms for a request made before offers', () => {
    expect(requestOutcomeOf({ start_at, end_at }, 'SYSTEM', at).terms).toBeNull();
  });
});
