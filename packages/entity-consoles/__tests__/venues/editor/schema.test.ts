import { describe, expect, it } from 'vitest';
import { makeVenueFormSchema } from '../../../src/venues/editor/schema';
import { venueToValues } from '../../../src/venues/editor/mappers';
import { venueRecord } from '../../fixtures';

/**
 * The venue form's validation.
 *
 * Bounds match the server's own, so the point of every case here is that the
 * admin is TOLD rather than finding out later that what they typed was silently
 * clamped or refused.
 */
const t = (key: string, options?: { vars?: Record<string, string | number> }) =>
  options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key;

const schema = makeVenueFormSchema(t);
const valid = () => venueToValues(venueRecord);

/** The first error on a field path, or '' when the field passed. */
function errorAt(values: unknown, path: string): string {
  const result = schema.safeParse(values);
  if (result.success) return '';
  const issue = result.error.issues.find((i) => i.path.join('.') === path);
  return issue?.message ?? '';
}

describe('makeVenueFormSchema', () => {
  it('accepts the record the server just gave us', () => {
    expect(schema.safeParse(valid()).success).toBe(true);
  });

  it('carries the venue-offer pricing switches through, and refuses a switch with no position', () => {
    const result = schema.safeParse(valid());
    expect(result.success && result.data.pricing_inclusion).toEqual(valid().pricing_inclusion);
    const broken = { ...valid(), pricing_inclusion: { ...valid().pricing_inclusion, venue_gst_inclusive: { follow: true } } };
    expect(schema.safeParse(broken).success).toBe(false);
    expect(schema.safeParse(broken).error?.issues[0]?.path).toEqual(['pricing_inclusion', 'venue_gst_inclusive', 'included']);
  });

  it('coerces a number typed into an MUI field from its string', () => {
    // The whole reason the numeric rules are z.coerce: a number input hands back
    // a STRING, and without coercion every numeric field fails on first keypress.
    const values = { ...valid(), capacity: '75' as unknown as number };
    const result = schema.safeParse(values);
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.capacity).toBe(75);
  });

  it('refuses a capacity below one', () => {
    expect(errorAt({ ...valid(), capacity: 0 }, 'capacity')).toContain('errMin');
  });

  it('refuses a fractional capacity', () => {
    expect(errorAt({ ...valid(), capacity: 12.5 }, 'capacity')).toContain('errWhole');
  });

  it('requires an owner account and a city', () => {
    expect(errorAt({ ...valid(), owner_user_id: '' }, 'owner_user_id')).toBe(
      'directory.venueEditor.errPickOwner',
    );
    const values = valid();
    values.location = { ...values.location, location_id: '' };
    expect(errorAt(values, 'location.location_id')).toBe('directory.venueEditor.errPickCity');
  });

  it('holds max_advance_days to the 60 the server clamps at', () => {
    const values = valid();
    values.settings.rules.max_advance_days = 90;
    expect(errorAt(values, 'settings.rules.max_advance_days')).toContain('errMax');
  });

  it('rejects a closing time that is not after the opening time', () => {
    const values = valid();
    values.settings.close = '08:00';
    expect(errorAt(values, 'settings.close')).toBe('directory.venueEditor.errCloseAfterOpen');
  });

  it('rejects a clock value that is not HH:mm', () => {
    const values = valid();
    values.settings.open = '8am';
    expect(errorAt(values, 'settings.open')).toContain('errClock');
  });

  it('rejects two cancellation bands sharing a notice window', () => {
    // Two bands with the same window is a policy that cannot be read — the later
    // one silently wins — so the server refuses it and so does the form.
    const values = valid();
    values.settings.charge_tiers = [
      { hours_before: 24, charge_type: 'PERCENT', value: 50 },
      { hours_before: 24, charge_type: 'AMOUNT', value: 100 },
    ];
    expect(errorAt(values, 'settings.charge_tiers')).toBe(
      'directory.venueEditor.errDuplicateBand',
    );
  });

  it('rejects two refund bands sharing a notice window', () => {
    const values = valid();
    values.settings.refund_tiers = [
      { hours_before: 24, refund_pct: 100 },
      { hours_before: 24, refund_pct: 50 },
    ];
    expect(errorAt(values, 'settings.refund_tiers')).toBe(
      'directory.venueEditor.errDuplicateBand',
    );
  });

  it('caps a PERCENT charge at 100 but lets a flat AMOUNT exceed it', () => {
    const percent = valid();
    percent.settings.charge_tiers = [{ hours_before: 24, charge_type: 'PERCENT', value: 150 }];
    expect(errorAt(percent, 'settings.charge_tiers.0.value')).toBe(
      'directory.venueEditor.errPercentCeiling',
    );

    const flat = valid();
    flat.settings.charge_tiers = [{ hours_before: 24, charge_type: 'AMOUNT', value: 5000 }];
    expect(schema.safeParse(flat).success).toBe(true);
  });

  it('caps both money percentages at 100', () => {
    expect(errorAt({ ...valid(), venue_share_pct: 120 }, 'venue_share_pct')).toContain('errMax');
    expect(errorAt({ ...valid(), venue_commission_pct: '-1' }, 'venue_commission_pct')).toContain(
      'errMin',
    );
  });

  it('allows an empty Pod Request override and refuses one past 1000', () => {
    expect(schema.safeParse({ ...valid(), host_requests_limit_override: '' }).success).toBe(true);
    expect(errorAt({ ...valid(), host_requests_limit_override: '1001' }, 'host_requests_limit_override')).toBe(
      'podRequests.overrideInvalid',
    );
  });

  it('checks GSTIN and PAN only when they are filled in', () => {
    expect(errorAt({ ...valid(), gstin: 'nope' }, 'gstin')).toBe('directory.venueEditor.errGstin');
    expect(errorAt({ ...valid(), pan: 'nope' }, 'pan')).toBe('directory.venueEditor.errPan');
    // Both are optional — a venue without paperwork on file still saves.
    expect(schema.safeParse({ ...valid(), gstin: '', pan: '' }).success).toBe(true);
  });

  it('accepts a blank pincode but refuses a malformed one', () => {
    const blank = valid();
    blank.location = { ...blank.location, pincode: '' };
    expect(schema.safeParse(blank).success).toBe(true);

    const bad = valid();
    bad.location = { ...bad.location, pincode: '!!' };
    expect(errorAt(bad, 'location.pincode')).toBe('directory.venueEditor.errPincode');
  });

  it('requires a name of at least two characters and an address of three', () => {
    expect(errorAt({ ...valid(), venue_name: 'A' }, 'venue_name')).toContain('errMinLen');
    expect(errorAt({ ...valid(), address_line1: 'x' }, 'address_line1')).toContain('errMinLen');
  });

  it('requires a venue type', () => {
    expect(errorAt({ ...valid(), venue_type: '' }, 'venue_type')).toContain('errRequired');
  });

  it('keeps every part of a space, the ones the form never shows included', () => {
    const table = { label: 'Table 5', capacity: '4', kind: 'TABLE', kind_other: '', photo_url: '', ai_enabled: true, table_id: 't5' };
    const result = schema.safeParse({ ...valid(), capacity_items: [table] });
    expect(result.success && result.data.capacity_items).toEqual([table]);
  });

  it('requires both halves of every document row', () => {
    const values = valid();
    values.documents = [{ type: '', url: '' }];
    expect(errorAt(values, 'documents.0.type')).toContain('errRequired');
    expect(errorAt(values, 'documents.0.url')).toContain('errRequired');
  });

  it('takes an owner phone with or without a leading +, as the owner form does', () => {
    expect(schema.safeParse({ ...valid(), owner_phone: '+919845012345' }).success).toBe(true);
    expect(schema.safeParse({ ...valid(), owner_phone: '9845012345' }).success).toBe(true);
    expect(errorAt({ ...valid(), owner_phone: '98450-12345' }, 'owner_phone')).toBe(
      'directory.venueEditor.errPhone:{"field":"directory.venueEditor.ownerPhone"}',
    );
    expect(errorAt({ ...valid(), owner_phone: '12345' }, 'owner_phone')).toContain('errPhone');
  });

  it('validates the owner contact through the shared rules', () => {
    expect(errorAt({ ...valid(), owner_email: 'not-an-email' }, 'owner_email')).toBeTruthy();
    expect(errorAt({ ...valid(), owner_phone: '123' }, 'owner_phone')).toBeTruthy();
    expect(errorAt({ ...valid(), owner_name: '' }, 'owner_name')).toBeTruthy();
  });

  it('bounds the auto-extend horizon to a year', () => {
    const values = valid();
    values.settings.auto_extend_horizon_days = 400;
    expect(errorAt(values, 'settings.auto_extend_horizon_days')).toContain('errMax');
  });

  it('bounds the auto-cancel trigger to a year of hours', () => {
    const values = valid();
    values.settings.trigger_hours = 9000;
    expect(errorAt(values, 'settings.trigger_hours')).toContain('errMax');
  });

  it('accepts every status the lifecycle allows and refuses anything else', () => {
    for (const status of ['DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED'] as const) {
      expect(schema.safeParse({ ...valid(), status }).success).toBe(true);
    }
    expect(schema.safeParse({ ...valid(), status: 'LIVE' }).success).toBe(false);
  });

  it('upper-cases GSTIN and PAN so a lower-case entry still matches', () => {
    const result = schema.safeParse({ ...valid(), gstin: '29abcde1234f1z5', pan: 'abcde1234f' });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.gstin).toBe('29ABCDE1234F1Z5');
      expect(result.data.pan).toBe('ABCDE1234F');
    }
  });
});

describe('makeVenueFormSchema — venue videos and the food extras', () => {
  it('keeps the venue videos trimmed, and reads a missing list as none', () => {
    const parsed = schema.safeParse({ ...valid(), videos: ['  https://youtu.be/dQw4w9WgXcQ  '] });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.videos).toEqual(['https://youtu.be/dQw4w9WgXcQ']);

    const defaulted = schema.safeParse({ ...valid(), videos: undefined });
    expect(defaulted.success).toBe(true);
    if (defaulted.success) expect(defaulted.data.videos).toEqual([]);
  });

  it('refuses a video address longer than the server stores', () => {
    expect(errorAt({ ...valid(), videos: [`https://cdn.example.test/${'x'.repeat(2048)}`] }, 'videos.0')).not.toBe('');
    expect(errorAt({ ...valid(), videos: [`https://cdn.example.test/${'x'.repeat(2000)}`] }, 'videos.0')).toBe('');
  });

  it('checks the FSSAI number, the original price and the tables while the venue serves food', () => {
    const values = valid();
    values.food_licences = { ...values.food_licences, fssai_number: '12345' };
    // Below the dish's 180 price.
    values.food_menu = values.food_menu.map((dish) => ({ ...dish, original_price: 100 }));
    values.food_tables = `1, ${'x'.repeat(21)}`;

    expect(errorAt(values, 'food_licences.fssai_number')).toBe('venueFoodOwner.licences.fssaiInvalid');
    expect(errorAt(values, 'food_menu.0.original_price')).toBe('venueFoodOwner.menu.originalPriceInvalid');
    expect(errorAt(values, 'food_tables')).toBe('venueFoodOwner.tables.tooLong:{"max":20}');
  });

  it('holds the dish videos and the tables to the config limits it is built with', () => {
    const capped = makeVenueFormSchema(t, {
      food_menu_limit: 10,
      food_image_limit: 3,
      food_price_max: 5000,
      food_discount_max_pct: 90,
      food_video_limit: 0,
      food_table_limit: 2,
    });
    const result = capped.safeParse(valid());
    expect(result.success).toBe(false);
    const issues = result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}=${issue.message}`);
    expect(issues).toContain('food_menu.0.videos=venueFoodOwner.videos.limit:{"max":0}');
    expect(issues).toContain('food_tables=venueFoodOwner.tables.limit:{"max":2}');
  });

  it('checks none of the food extras while the venue serves no food', () => {
    const values = valid();
    values.offers_food = false;
    values.food_licences = { ...values.food_licences, fssai_number: '12345' };
    values.food_tables = `1, ${'x'.repeat(21)}`;
    expect(schema.safeParse(values).success).toBe(true);
  });
});
