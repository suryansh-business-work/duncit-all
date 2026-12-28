import { describe, expect, it } from 'vitest';
import { AD_REQUEST_BUNDLE, createTranslator, flattenCatalogue } from '@duncit/i18n';
import {
  AD_DURATION_FALLBACK,
  AD_PRICING_KEY_BY_POSITION,
  AD_STATUS_VALUES,
  adDayLabel,
  adDurationWindow,
  adMediaTypeOptions,
  adPositionLabel,
  adPositionOptions,
  adStatusOptions,
  adTypeLabel,
  blankAdRequestValues,
  buildAdRequestSchema,
  formatAdCost,
  makeAdRequestSchema,
  toSubmitAdRequestInput,
  type AdPricing,
} from '../src/schemas';

const { t } = createTranslator({ locale: 'en-IN', fallback: flattenCatalogue(AD_REQUEST_BUNDLE) });

const makeAdPricing = (over: Partial<AdPricing> = {}): AdPricing => ({
  auto_per_day: 500,
  home_bottom_per_day: 500,
  sidebar_per_day: 500,
  explore_scroll_per_day: 500,
  status_per_day: 500,
  venue_list_per_day: 500,
  club_list_per_day: 500,
  pod_list_per_day: 500,
  pod_details_per_day: 500,
  currency_symbol: '₹',
  ...over,
});

const AD_POSITION_OPTIONS = adPositionOptions(t);
const AD_MEDIA_TYPE_OPTIONS = adMediaTypeOptions(t);

describe('adPositionLabel', () => {
  it('maps a known position to its display label', () => {
    expect(adPositionLabel('EXPLORE_SCROLL', t)).toBe('Explore Scroll');
    expect(adPositionLabel('AUTO', t)).toBe('Auto (all placements)');
  });

  it('falls back to the raw value for a position it does not know', () => {
    expect(adPositionLabel('SOMETHING_NEW', t)).toBe('SOMETHING_NEW');
  });

  it('has a label for every position option', () => {
    for (const option of AD_POSITION_OPTIONS) {
      expect(adPositionLabel(option.value, t)).toBe(option.label);
    }
  });

  it('has a pricing key for every position option', () => {
    for (const option of AD_POSITION_OPTIONS) {
      expect(AD_PRICING_KEY_BY_POSITION[option.value]).toBeTruthy();
    }
  });
});

describe('adTypeLabel', () => {
  it('maps a known media type to its display label', () => {
    expect(adTypeLabel('IMAGE', t)).toBe('Image');
    expect(adTypeLabel('VIDEO', t)).toBe('Video');
  });

  it('falls back to the raw value for a media type it does not know', () => {
    expect(adTypeLabel('GIF', t)).toBe('GIF');
  });

  it('has a label for every media type option', () => {
    for (const option of AD_MEDIA_TYPE_OPTIONS) {
      expect(adTypeLabel(option.value, t)).toBe(option.label);
    }
  });
});

describe('formatAdCost', () => {
  it('shows a whole amount without decimals', () => {
    expect(formatAdCost(1200, '₹')).toBe('₹1,200');
  });

  it('shows a fractional amount with two decimals', () => {
    expect(formatAdCost(1200.5, '₹')).toBe('₹1,200.50');
  });

  it('uses the symbol it is given', () => {
    expect(formatAdCost(0, '$')).toBe('$0');
  });
});

const adRequestSchema = buildAdRequestSchema(t);

const DAY_MS = 24 * 60 * 60 * 1000;

const valid = {
  ...blankAdRequestValues(),
  ad_title: 'Weekend Mega Sale',
  ad_description: 'Flat discounts on every listing this weekend only.',
  media_url: 'https://ik.imagekit.io/duncit/ads/banner.png',
};

const messages = (result: ReturnType<typeof adRequestSchema.safeParse>) =>
  result.success ? '' : result.error.issues.map((issue) => issue.message).join(' ');

describe('adRequestSchema', () => {
  it('accepts a valid ad request', () => {
    expect(adRequestSchema.parse(valid).ad_title).toBe('Weekend Mega Sale');
  });

  it('rejects a title shorter than 3 characters', () => {
    expect(messages(adRequestSchema.safeParse({ ...valid, ad_title: 'Hi' }))).toMatch(/ad title/i);
  });

  it('rejects a description shorter than 10 characters', () => {
    expect(messages(adRequestSchema.safeParse({ ...valid, ad_description: 'Too short' }))).toMatch(/ad description/i);
  });

  it('requires the ad media upload', () => {
    expect(messages(adRequestSchema.safeParse({ ...valid, media_url: '' }))).toMatch(/upload the ad media/i);
  });

  it('rejects a start date before today', () => {
    const yesterday = new Date(Date.now() - DAY_MS).toISOString();
    expect(messages(adRequestSchema.safeParse({ ...valid, start_at: yesterday }))).toMatch(/today or later/i);
  });

  it('rejects an unparseable start date', () => {
    expect(messages(adRequestSchema.safeParse({ ...valid, start_at: 'not-a-date' }))).toMatch(/valid date/i);
  });

  it('rejects a duration below a single day', () => {
    expect(messages(adRequestSchema.safeParse({ ...valid, duration_days: 0 }))).toMatch(/at least 1 day/i);
  });

  it('caps the duration at the window it is given, not at a constant', () => {
    // The ceiling is a Marketing setting now: a 90-day campaign is valid when
    // that is what they sell, and 31 is not when it is not.
    const short = makeAdRequestSchema({ min: 1, max: 30 }, t);
    const long = makeAdRequestSchema({ min: 1, max: 90 }, t);
    expect(messages(short.safeParse({ ...valid, duration_days: 31 }))).toMatch(/at most 30 days/i);
    expect(long.safeParse({ ...valid, duration_days: 31 }).success).toBe(true);
    expect(messages(long.safeParse({ ...valid, duration_days: 91 }))).toMatch(/at most 90 days/i);
  });

  it('rejects a non-http redirect URL but accepts blank/https', () => {
    expect(messages(adRequestSchema.safeParse({ ...valid, redirect_url: 'ftp://example.com' }))).toMatch(/redirect url/i);
    expect(adRequestSchema.safeParse({ ...valid, redirect_url: '' }).success).toBe(true);
    expect(adRequestSchema.safeParse({ ...valid, redirect_url: 'https://duncit.com/offer' }).success).toBe(true);
  });

  it('rejects a redirect URL the URL constructor cannot parse (catch branch)', () => {
    expect(messages(adRequestSchema.safeParse({ ...valid, redirect_url: 'not-a-valid-url' }))).toMatch(/redirect url/i);
  });

  it('defaults a missing redirect URL to an empty string', () => {
    const withoutRedirect: Record<string, unknown> = { ...valid };
    delete withoutRedirect.redirect_url;
    expect(adRequestSchema.parse(withoutRedirect).redirect_url).toBe('');
  });
});

describe('toSubmitAdRequestInput', () => {
  it('drops empty optionals and normalises start_at to ISO', () => {
    const input = toSubmitAdRequestInput(valid);
    expect(input.redirect_url).toBeUndefined();
    expect(input.target_audience).toBeUndefined();
    expect(new Date(input.start_at).toISOString()).toBe(input.start_at);
  });

  it('keeps optionals and maps media/position/duration through', () => {
    const input = toSubmitAdRequestInput({
      ...valid,
      ad_type: 'VIDEO',
      position: 'POD_DETAILS',
      duration_days: 30,
      redirect_url: 'https://duncit.com/offer',
      target_audience: 'Young professionals in Indore',
    });
    expect(input.ad_type).toBe('VIDEO');
    expect(input.position).toBe('POD_DETAILS');
    expect(input.duration_days).toBe(30);
    expect(input.media_url).toBe(valid.media_url);
    expect(input.redirect_url).toBe('https://duncit.com/offer');
    expect(input.target_audience).toBe('Young professionals in Indore');
  });
});

const AD_STATUS_OPTIONS = adStatusOptions(t);

describe('adStatusOptions', () => {
  it('lists every review state in display order with its label', () => {
    expect(AD_STATUS_OPTIONS).toEqual([
      { value: 'PENDING', label: 'Pending' },
      { value: 'APPROVED', label: 'Approved' },
      { value: 'LIVE', label: 'Live' },
      { value: 'REJECTED', label: 'Rejected' },
      { value: 'EXPIRED', label: 'Expired' },
    ]);
  });

  it('has an option for every declared status value', () => {
    for (const value of AD_STATUS_VALUES) {
      expect(AD_STATUS_OPTIONS.find((option) => option.value === value)).toBeTruthy();
    }
  });
});

describe('adDurationWindow', () => {
  it('falls back to the shipped 1–30 window when no pricing is loaded', () => {
    expect(adDurationWindow()).toEqual({ min: 1, max: 30 });
    expect(adDurationWindow(null)).toEqual({ min: 1, max: 30 });
  });

  it('falls back for a pricing row that predates the window setting', () => {
    expect(adDurationWindow(makeAdPricing())).toEqual({ min: 1, max: 30 });
  });

  it('uses the window Marketing configured on the pricing row', () => {
    expect(adDurationWindow(makeAdPricing({ min_days: 3, max_days: 90 }))).toEqual({
      min: 3,
      max: 90,
    });
  });

  it('rounds fractional day counts to whole days', () => {
    expect(adDurationWindow(makeAdPricing({ min_days: 2.4, max_days: 44.6 }))).toEqual({
      min: 2,
      max: 45,
    });
  });

  it('treats a zero as unset and clamps a negative bound to one day', () => {
    expect(adDurationWindow(makeAdPricing({ min_days: 0, max_days: 0 }))).toEqual({
      min: 1,
      max: 30,
    });
    expect(adDurationWindow(makeAdPricing({ min_days: -5, max_days: -2 }))).toEqual({
      min: 1,
      max: 1,
    });
  });
});

describe('adDayLabel', () => {
  it('says months, weeks or days, whichever a person would', () => {
    expect(adDayLabel(1, t)).toBe('1 day');
    expect(adDayLabel(10, t)).toBe('10 days');
    expect(adDayLabel(7, t)).toBe('1 week');
    expect(adDayLabel(14, t)).toBe('2 weeks');
    expect(adDayLabel(30, t)).toBe('1 month');
    expect(adDayLabel(90, t)).toBe('3 months');
  });
});

describe('makeAdRequestSchema before the prices load', () => {
  it('holds the shipped window, and never one that ends before it starts', () => {
    const values = { ...valid, duration_days: 5 };
    expect(makeAdRequestSchema(AD_DURATION_FALLBACK, t).safeParse(values).success).toBe(true);
    expect(makeAdRequestSchema({ min: 5, max: 2 }, t).safeParse(values).success).toBe(true);
  });
});
