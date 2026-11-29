/**
 * Venue-offer pricing switches, shared by mWeb, the native app, the Partners
 * console, the Venues and Hosts consoles and Finance (rules 29 + 56).
 *
 * Two switches say whether a price offered for a venue already includes the
 * venue's GST and Duncit's venue commission, or has them added on top. Each is
 * set at three levels and the first one set wins: the host's own (for the
 * offers they send) → the venue's → Finance › Default Deductions. The server
 * resolves and applies them (finance/pricingInclusion, venuePricing.split) and
 * freezes the answer on every quote; this module only names the switches, maps
 * a form to the API's input and carries the operations as SDL strings.
 */

/** Where a pair of switches is set; the first level set wins: HOST → VENUE → DEFAULT. */
export type PricingInclusionLevel = 'DEFAULT' | 'VENUE' | 'HOST';

/** The two switches, as a venue and a host store them. */
export type PricingInclusionKey = 'venue_gst_inclusive' | 'venue_commission_inclusive';

/** One venue's or host's own switches: true = inside the price, false = on top, null = follow the level above. */
export type VenuePricingInclusion = Record<PricingInclusionKey, boolean | null>;

/** Finance's defaults — what a switch left to follow resolves to when nothing below sets it. */
export interface VenuePricingInclusionDefaults {
  gst_inclusive: boolean;
  commission_inclusive: boolean;
}

/** One switch: its stored field, its default's field and its copy keys. */
export interface PricingInclusionSwitch {
  key: PricingInclusionKey;
  defaultKey: keyof VenuePricingInclusionDefaults;
  labelKey: string;
  /** The switch's short name on a read-only summary (a record card, a review panel). */
  shortKey: string;
  /** The info button's text: why the setting exists. */
  infoKey: string;
  /** The hint under the switch, for each position. */
  hintOnKey: string;
  hintOffKey: string;
}

/** The two switches, in the order every surface shows them. */
export const PRICING_INCLUSION_SWITCHES: readonly [PricingInclusionSwitch, PricingInclusionSwitch] = [
  {
    key: 'venue_gst_inclusive',
    defaultKey: 'gst_inclusive',
    labelKey: 'availability.pricingInclusion.gst.label',
    shortKey: 'availability.pricingInclusion.gst.short',
    infoKey: 'availability.pricingInclusion.gst.info',
    hintOnKey: 'availability.pricingInclusion.gst.hintOn',
    hintOffKey: 'availability.pricingInclusion.gst.hintOff',
  },
  {
    key: 'venue_commission_inclusive',
    defaultKey: 'commission_inclusive',
    labelKey: 'availability.pricingInclusion.commission.label',
    shortKey: 'availability.pricingInclusion.commission.short',
    infoKey: 'availability.pricingInclusion.commission.info',
    hintOnKey: 'availability.pricingInclusion.commission.hintOn',
    hintOffKey: 'availability.pricingInclusion.commission.hintOff',
  },
];

/** The card's own copy keys. */
export const PRICING_INCLUSION_COPY = {
  title: 'availability.pricingInclusion.title',
  included: 'availability.pricingInclusion.included',
  onTop: 'availability.pricingInclusion.onTop',
  infoLabel: 'availability.pricingInclusion.infoLabel',
  appliesNote: 'availability.pricingInclusion.appliesNote',
  save: 'availability.pricingInclusion.save',
  saved: 'availability.pricingInclusion.saved',
  saveFailed: 'availability.pricingInclusion.saveFailed',
  loadFailed: 'availability.pricingInclusion.loadFailed',
} as const;

/** What each level's card says it is for. */
export const PRICING_INCLUSION_INTRO_KEY: Readonly<Record<PricingInclusionLevel, string>> = {
  DEFAULT: 'availability.pricingInclusion.introDefault',
  VENUE: 'availability.pricingInclusion.introVenue',
  HOST: 'availability.pricingInclusion.introHost',
};

/** The "follow" option's label for a level — `{value}` is what following means today. DEFAULT has none. */
export function pricingInclusionFollowKey(level: PricingInclusionLevel): string | null {
  if (level === 'VENUE') return 'availability.pricingInclusion.followDefault';
  if (level === 'HOST') return 'availability.pricingInclusion.followVenue';
  return null;
}

/** The hint under a switch in the position it is in. */
export const pricingInclusionHintKey = (sw: Readonly<PricingInclusionSwitch>, included: boolean): string =>
  included ? sw.hintOnKey : sw.hintOffKey;

/**
 * A level's stored switch as the phrase a read-only summary shows — included,
 * on top, or following the level above (a venue follows Finance's default, a
 * host the venue's setting). The Venues and Hosts consoles' record cards and
 * the Onboarding review panels say it this way; the editors are elsewhere.
 */
export function pricingInclusionValueKey(value: boolean | null | undefined, level: PricingInclusionLevel): string {
  if (value === true) return 'availability.pricingInclusion.summary.included';
  if (value === false) return 'availability.pricingInclusion.summary.onTop';
  return level === 'HOST' ? 'availability.pricingInclusion.summary.followsVenue' : 'availability.pricingInclusion.summary.followsDefault';
}

/** A switch in a form: follow the level above, or this level's own position. */
export interface PricingInclusionChoice {
  follow: boolean;
  included: boolean;
}

export type PricingInclusionFormValues = Record<PricingInclusionKey, PricingInclusionChoice>;

/**
 * A level's stored switches as form values. A switch left to follow shows the
 * position it follows (`inherited`), so the form never reads as "off" when it
 * means "the default". DEFAULT has nothing above it and never follows.
 */
export function pricingInclusionFormValues(
  own: Partial<VenuePricingInclusion> | null | undefined,
  inherited: Readonly<VenuePricingInclusionDefaults>,
  level: PricingInclusionLevel
): PricingInclusionFormValues {
  const choice = (sw: PricingInclusionSwitch): PricingInclusionChoice => {
    const value = own?.[sw.key];
    const set = typeof value === 'boolean';
    return { follow: level !== 'DEFAULT' && !set, included: set ? value : inherited[sw.defaultKey] };
  };
  return {
    venue_gst_inclusive: choice(PRICING_INCLUSION_SWITCHES[0]),
    venue_commission_inclusive: choice(PRICING_INCLUSION_SWITCHES[1]),
  };
}

/** Form values as the API's input: a followed switch is sent as null (DEFAULT always sends its position). */
export function pricingInclusionInput(values: Readonly<PricingInclusionFormValues>, level: PricingInclusionLevel): VenuePricingInclusion {
  const out = (choice: PricingInclusionChoice) => (level !== 'DEFAULT' && choice.follow ? null : choice.included);
  return {
    venue_gst_inclusive: out(values.venue_gst_inclusive),
    venue_commission_inclusive: out(values.venue_commission_inclusive),
  };
}

/** Finance's defaults for any signed-in user — the hints say what "follow" means today. */
export const VENUE_PRICING_INCLUSION_DEFAULTS_SDL = `
  query VenuePricingInclusionDefaults {
    venuePricingInclusionDefaults {
      gst_inclusive
      commission_inclusive
    }
  }
`;

/** The signed-in host's own switches, with Finance's defaults beside them. */
export const MY_VENUE_PRICING_INCLUSION_SDL = `
  query MyVenuePricingInclusion {
    myVenuePricingInclusion {
      venue_gst_inclusive
      venue_commission_inclusive
    }
    venuePricingInclusionDefaults {
      gst_inclusive
      commission_inclusive
    }
  }
`;

/** The signed-in host saves their own switches. */
export const SET_MY_VENUE_PRICING_INCLUSION_SDL = `
  mutation SetMyVenuePricingInclusion($input: VenuePricingInclusionInput!) {
    setMyVenuePricingInclusion(input: $input) {
      venue_gst_inclusive
      venue_commission_inclusive
    }
  }
`;

/** A venue's switches — its owner, or venue governance and Finance. */
export const SET_VENUE_PRICING_INCLUSION_SDL = `
  mutation SetVenuePricingInclusion($venue_doc_id: ID!, $input: VenuePricingInclusionInput!) {
    setVenuePricingInclusion(venue_doc_id: $venue_doc_id, input: $input) {
      id
      venue_gst_inclusive
      venue_commission_inclusive
    }
  }
`;

/** A host's switches, set by staff (Finance, the Onboarding and Hosts consoles). */
export const SET_HOST_PRICING_INCLUSION_SDL = `
  mutation SetHostPricingInclusion($user_id: ID!, $input: VenuePricingInclusionInput!) {
    setHostPricingInclusion(user_id: $user_id, input: $input) {
      venue_gst_inclusive
      venue_commission_inclusive
    }
  }
`;
