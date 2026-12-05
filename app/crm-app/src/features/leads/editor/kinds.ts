import {
  makeCommunityLeadSchema,
  makeCreatorLeadSchema,
  makeEcommLeadSchema,
  makeHostLeadSchema,
  makeVenueLeadSchema,
  withSocialLinks,
  type Translate,
} from '@duncit/forms/schemas';

import type { LeadKind } from '@/features/leads/leadKinds';
import type { FormSchema } from '@/utils/form-resolver';
import type { EditorField, EditorSection, StatusList } from './fields';
import {
  CATEGORIES,
  contactsSection,
  DYNAMIC,
  DYNAMIC_SECTION,
  INSTAGRAM,
  location,
  photo,
  servicesSection,
  SOCIAL_LINKS,
  SOCIAL_SECTION,
  superCategory,
  TAGS,
  trackingSection,
  website,
  websiteSection,
} from './sharedSections';

export interface KindEditor {
  /** The field that names a lead of this kind. */
  nameField: string;
  /** The portal's rules for this kind, shared through @duncit/forms/schemas. */
  schema: (t: Translate) => FormSchema;
  /** Which crmLeadConfig list holds this kind's statuses (the portal's own choice per kind). */
  statusList: StatusList;
  /** Venue, host and ecomm sections are numbered as they come; the prospect titles carry their own numbers. */
  numbered: boolean;
  /** Expand all / Collapse all over the sections (the portal's venue form). */
  expandAll: boolean;
  /** The portal form's sections and fields, in its order. */
  sections: EditorSection[];
}

const multiline = (
  name: string,
  labelKey: string,
  more: { hintKey?: string; required?: boolean } = {},
): EditorField => ({ ...more, name, type: 'multiline', labelKey });
const text = (name: string, labelKey: string, hintKey?: string): EditorField => ({
  name,
  type: 'text',
  labelKey,
  hintKey,
});

const VENUE_SECTIONS: EditorSection[] = [
  {
    id: 'details',
    titleKey: 'crm.forms.sections.venueDetails',
    fields: [
      superCategory('crm.forms.venueSuperCategoryHint'),
      CATEGORIES,
      { name: 'venue_name', type: 'text', labelKey: 'crm.forms.venueName', required: true },
      {
        name: 'space_type',
        type: 'choice',
        labelKey: 'crm.forms.indoorOutdoorBoth',
        list: 'space_types',
        allowNone: true,
      },
      {
        name: 'venue_types',
        type: 'multi',
        labelKey: 'crm.forms.venueType',
        list: 'venue_types',
        required: true,
      },
      {
        name: 'venue_type_other',
        type: 'text',
        labelKey: 'crm.forms.otherVenueTypePleaseSpecify',
        hintKey: 'crm.forms.otherVenueTypeHint',
        required: true,
        onlyWith: { field: 'venue_types', value: 'Other' },
      },
      multiline('venue_description', 'crm.forms.venueDescription'),
      { name: 'capacity_min', type: 'int', labelKey: 'crm.forms.capacityMin' },
      { name: 'capacity_max', type: 'int', labelKey: 'crm.forms.capacityMax' },
    ],
  },
  {
    id: 'location',
    titleKey: 'crm.common.location',
    fields: [
      location(true),
      multiline('full_address', 'crm.forms.fullAddress', { required: true }),
      text('landmark', 'crm.common.landmark'),
      { name: 'map_link', type: 'link', labelKey: 'crm.forms.googleMapsLinkCoordinates' },
    ],
  },
  contactsSection('crm.common.contacts'),
  {
    id: 'suitability',
    titleKey: 'crm.forms.sections.eventSuitability',
    fields: [
      {
        name: 'event_suitability',
        type: 'multi',
        labelKey: 'crm.forms.venueSuitableFor',
        list: 'venue_event_suitability',
      },
    ],
  },
  {
    id: 'availability',
    titleKey: 'crm.forms.sections.availability',
    fields: [
      {
        name: 'available_days',
        type: 'multi',
        labelKey: 'crm.forms.availableDays',
        list: 'week_days',
      },
      text('available_time_slots', 'crm.forms.availableTimeSlots'),
      {
        name: 'booking_notice',
        type: 'choice',
        labelKey: 'crm.forms.bookingNoticeRequired',
        list: 'booking_notices',
        allowNone: true,
      },
    ],
  },
  {
    id: 'commercial',
    titleKey: 'crm.forms.sections.commercial',
    fields: [
      {
        name: 'pricing_models',
        type: 'multi',
        labelKey: 'crm.forms.pricingModel',
        list: 'pricing_models',
      },
      { name: 'expected_charges', type: 'int', labelKey: 'crm.forms.expectedCharges' },
      { name: 'security_deposit', type: 'int', labelKey: 'crm.forms.securityDeposit' },
      { name: 'gst_applicable', type: 'toggle', labelKey: 'crm.forms.gstApplicable' },
      { name: 'invoice_available', type: 'toggle', labelKey: 'crm.forms.invoiceAvailable' },
    ],
  },
  {
    id: 'amenities',
    titleKey: 'crm.forms.sections.amenities',
    fields: [
      {
        name: 'amenities',
        type: 'multi',
        labelKey: 'crm.forms.amenitiesAvailableAtTheVenue',
        list: 'amenities',
      },
    ],
  },
  {
    id: 'media',
    titleKey: 'crm.forms.sections.media',
    fields: [
      {
        name: 'photos',
        type: 'media',
        labelKey: 'crm.forms.venuePhotos',
        hintKey: 'crm.forms.uploadToImagekitJpgPngUp',
        folder: 'crm/venue-photos',
        media: 'image',
      },
      {
        name: 'videos',
        type: 'media',
        labelKey: 'crm.forms.venueVideos',
        hintKey: 'crm.forms.uploadToImagekitMp4UpTo',
        folder: 'crm/venue-videos',
        media: 'video',
      },
      { name: 'brochure_url', type: 'link', labelKey: 'crm.forms.brochureRateCardUrl' },
    ],
  },
  websiteSection('crm.forms.venueWebsiteHint'),
  SOCIAL_SECTION,
  servicesSection('VENUE'),
  {
    id: 'linked-hosts',
    titleKey: 'crm.forms.linkedHostLeads',
    fields: [
      {
        name: 'linked_host_ids',
        type: 'linkedHosts',
        labelKey: 'crm.forms.linkedHostLeads',
        hintKey: 'crm.forms.optionalLinkHostLeadsWhoHost',
      },
    ],
  },
  {
    id: 'branding',
    titleKey: 'crm.forms.sections.logoTags',
    fields: [photo('logo_url', 'crm.forms.venueLogo', 'crm/venue-logos', 'square'), TAGS],
  },
  DYNAMIC_SECTION,
  trackingSection({
    titleKey: 'crm.forms.sections.leadTracking',
    statuses: 'venue_lead_statuses',
    notes: 'remarks',
  }),
];

const HOST_SECTIONS: EditorSection[] = [
  {
    id: 'details',
    titleKey: 'crm.forms.sections.basicDetails',
    fields: [
      superCategory('crm.forms.hostSuperCategoryHint'),
      CATEGORIES,
      { name: 'host_name', type: 'text', labelKey: 'crm.forms.hostName', required: true },
      {
        name: 'host_type',
        type: 'choice',
        labelKey: 'crm.forms.hostType',
        list: 'host_types',
        allowNone: true,
      },
      text('organization_name', 'crm.forms.organizationCommunityName'),
      location(),
    ],
  },
  contactsSection('crm.forms.sections.contactDetails'),
  {
    id: 'preferences',
    titleKey: 'crm.forms.sections.eventPreferences',
    fields: [
      {
        name: 'interests',
        type: 'multi',
        labelKey: 'crm.forms.interestedInHosting',
        list: 'host_interests',
      },
      {
        name: 'expected_audience_size',
        type: 'choice',
        labelKey: 'crm.forms.expectedAudienceSize',
        list: 'audience_sizes',
        allowNone: true,
      },
      {
        name: 'frequency',
        type: 'choice',
        labelKey: 'crm.common.frequency',
        list: 'frequencies',
        allowNone: true,
      },
    ],
  },
  {
    id: 'budget',
    titleKey: 'crm.forms.sections.budgetRevenue',
    fields: [
      text('budget_range', 'crm.forms.budgetRange'),
      {
        name: 'revenue_models',
        type: 'multi',
        labelKey: 'crm.forms.revenueModelPreference',
        list: 'revenue_models',
      },
      { name: 'need_venue', type: 'toggle', labelKey: 'crm.forms.needVenueFromUs' },
      { name: 'need_vendor', type: 'toggle', labelKey: 'crm.forms.needVendorServices' },
    ],
  },
  {
    id: 'timeline',
    titleKey: 'crm.forms.sections.timeline',
    fields: [
      { name: 'preferred_event_date', type: 'date', labelKey: 'crm.forms.preferredEventDate' },
      {
        name: 'preferred_day',
        type: 'choice',
        labelKey: 'crm.forms.preferredDay',
        list: 'week_days',
        allowNone: true,
      },
      text('preferred_time_slot', 'crm.forms.preferredTimeSlot'),
    ],
  },
  SOCIAL_SECTION,
  {
    id: 'reach',
    titleKey: 'crm.forms.sections.reach',
    fields: [
      { name: 'community_link', type: 'link', labelKey: 'crm.forms.whatsappCommunityGroupLink' },
      { name: 'community_size', type: 'int', labelKey: 'crm.forms.communitySize' },
      { name: 'past_attendees', type: 'int', labelKey: 'crm.forms.approxPastAttendees' },
      {
        name: 'previous_events_hosted',
        type: 'toggle',
        labelKey: 'crm.forms.previousEventsHosted',
      },
    ],
  },
  websiteSection('crm.forms.hostWebsiteHint'),
  servicesSection('HOST'),
  {
    id: 'branding',
    titleKey: 'crm.forms.sections.photoTags',
    fields: [photo('profile_photo_url', 'crm.forms.profilePhoto', 'crm/host-photos'), TAGS],
  },
  DYNAMIC_SECTION,
  trackingSection({
    titleKey: 'crm.forms.sections.internalTracking',
    statuses: 'host_lead_statuses',
    notes: 'notes',
    first: [
      {
        name: 'host_intent_scores',
        type: 'multi',
        labelKey: 'crm.forms.hostIntentScore',
        list: 'host_intent_scores',
      },
    ],
  }),
];

const ECOMM_SECTIONS: EditorSection[] = [
  {
    id: 'details',
    titleKey: 'crm.forms.sections.basicDetails',
    fields: [
      superCategory('crm.forms.ecommSuperCategoryHint'),
      CATEGORIES,
      { name: 'seller_name', type: 'text', labelKey: 'crm.forms.sellerName', required: true },
      text('brand_name', 'crm.forms.brandName'),
      text('business_type', 'crm.forms.businessType', 'crm.forms.businessTypeHint'),
      location(),
    ],
  },
  contactsSection('crm.forms.sections.contactDetails'),
  {
    id: 'catalogue',
    titleKey: 'crm.forms.sections.productsCatalogue',
    fields: [
      {
        name: 'product_categories',
        type: 'tags',
        labelKey: 'crm.common.productCategories',
        hintKey: 'crm.forms.whatTheSellerSellsEG',
      },
      text('catalog_size', 'crm.forms.catalogueSize', 'crm.forms.catalogueSizeHint'),
      text('price_range', 'crm.forms.priceRange', 'crm.forms.priceRangeHint'),
      text('fulfilment_mode', 'crm.forms.fulfilmentMode', 'crm.forms.fulfilmentModeHint'),
      text('monthly_orders', 'crm.forms.monthlyOrders', 'crm.forms.monthlyOrdersHint'),
    ],
  },
  {
    id: 'presence',
    titleKey: 'crm.forms.sections.taxPresence',
    fields: [
      text('gst_number', 'crm.forms.gstNumber'),
      { name: 'gst_applicable', type: 'toggle', labelKey: 'crm.common.gstApplicable' },
      website(),
      INSTAGRAM,
      SOCIAL_LINKS,
      {
        name: 'marketplace_links',
        type: 'tags',
        labelKey: 'crm.forms.marketplaceLinks',
        hintKey: 'crm.forms.amazonFlipkartMeeshoStoreLinksPress',
      },
    ],
  },
  servicesSection('ECOMM'),
  {
    id: 'branding',
    titleKey: 'crm.forms.sections.photoTagsCustom',
    fields: [
      photo('profile_photo_url', 'crm.forms.brandSellerPhoto', 'crm/ecomm-photos'),
      TAGS,
      DYNAMIC,
    ],
  },
  trackingSection({
    titleKey: 'crm.forms.sections.internalTracking',
    statuses: 'ecomm_lead_statuses',
    notes: 'notes',
  }),
];

/** The sections creator and community leads end with: presence, services, photo + custom fields, tracking. */
const prospectTail = (
  appliesTo: 'CREATOR' | 'COMMUNITY',
  folder: string,
  statuses: StatusList,
): EditorSection[] => [
  websiteSection(),
  SOCIAL_SECTION,
  servicesSection(appliesTo, 'crm.common.servicesOffered'),
  {
    id: 'branding',
    titleKey: 'crm.prospectLeads.sectionBranding',
    fields: [photo('profile_photo_url', 'crm.prospectLeads.photo', folder), TAGS, DYNAMIC],
  },
  trackingSection({
    titleKey: 'crm.prospectLeads.sectionTracking',
    statuses,
    notes: 'notes',
  }),
];

const CREATOR_SECTIONS: EditorSection[] = [
  {
    id: 'details',
    titleKey: 'crm.prospectLeads.sectionProfile',
    fields: [
      superCategory('crm.creatorLeads.superCategoryHint'),
      {
        name: 'creator_name',
        type: 'text',
        labelKey: 'crm.creatorLeads.creatorName',
        required: true,
      },
      text('handle', 'crm.creatorLeads.handle', 'crm.creatorLeads.handleHint'),
      {
        name: 'primary_platform',
        type: 'choice',
        labelKey: 'crm.creatorLeads.primaryPlatform',
        list: 'creator_platforms',
        allowNone: true,
      },
      location(),
    ],
  },
  contactsSection('crm.prospectLeads.sectionContacts'),
  {
    id: 'reach',
    titleKey: 'crm.creatorLeads.sectionReach',
    fields: [
      {
        name: 'niches',
        type: 'tags',
        labelKey: 'crm.creatorLeads.niches',
        hintKey: 'crm.creatorLeads.nichesHint',
      },
      { name: 'followers_count', type: 'int', labelKey: 'crm.creatorLeads.followers' },
      {
        name: 'engagement_rate',
        type: 'float',
        labelKey: 'crm.creatorLeads.engagementRate',
        hintKey: 'crm.creatorLeads.engagementHint',
      },
      {
        name: 'profile_links',
        type: 'tags',
        labelKey: 'crm.creatorLeads.profileLinks',
        hintKey: 'crm.creatorLeads.profileLinksHint',
      },
      {
        name: 'collaboration_types',
        type: 'multi',
        labelKey: 'crm.creatorLeads.collaborationTypes',
        list: 'collaboration_types',
      },
      multiline('rate_card', 'crm.creatorLeads.rateCard', {
        hintKey: 'crm.creatorLeads.rateCardHint',
      }),
    ],
  },
  ...prospectTail('CREATOR', 'crm/creator-photos', 'creator_lead_statuses'),
];

const COMMUNITY_SECTIONS: EditorSection[] = [
  {
    id: 'details',
    titleKey: 'crm.prospectLeads.sectionProfile',
    fields: [
      superCategory('crm.communityLeads.superCategoryHint'),
      {
        name: 'community_name',
        type: 'text',
        labelKey: 'crm.communityLeads.communityName',
        required: true,
      },
      {
        name: 'community_type',
        type: 'choice',
        labelKey: 'crm.communityLeads.communityType',
        list: 'community_types',
        allowNone: true,
      },
      {
        name: 'platform',
        type: 'choice',
        labelKey: 'crm.communityLeads.platform',
        list: 'community_platforms',
        allowNone: true,
      },
      {
        name: 'community_link',
        type: 'link',
        labelKey: 'crm.communityLeads.communityLink',
        hintKey: 'crm.communityLeads.communityLinkHint',
      },
      location(),
    ],
  },
  contactsSection('crm.prospectLeads.sectionContacts'),
  {
    id: 'reach',
    titleKey: 'crm.communityLeads.sectionDetails',
    fields: [
      { name: 'member_count', type: 'int', labelKey: 'crm.communityLeads.members' },
      {
        name: 'meetup_frequency',
        type: 'choice',
        labelKey: 'crm.communityLeads.meetupFrequency',
        list: 'frequencies',
        allowNone: true,
      },
      {
        name: 'interests',
        type: 'tags',
        labelKey: 'crm.communityLeads.interests',
        hintKey: 'crm.communityLeads.interestsHint',
      },
      {
        name: 'partnership_interests',
        type: 'tags',
        labelKey: 'crm.communityLeads.partnershipInterests',
        hintKey: 'crm.communityLeads.partnershipInterestsHint',
      },
    ],
  },
  ...prospectTail('COMMUNITY', 'crm/community-photos', 'community_lead_statuses'),
];

/**
 * The lead editor of each kind: every section and field of the portal's form,
 * in its order and under its labels, with the same shared rules. One list per
 * kind drives what is drawn, what is loaded into the form and what is sent.
 */
export const KIND_EDITORS: Record<LeadKind, KindEditor> = {
  VENUE_LEAD: {
    nameField: 'venue_name',
    // Venue leads had no Instagram field in their first schema, so it is added here as the portal adds it.
    schema: (t) => withSocialLinks(makeVenueLeadSchema(t), t, true),
    statusList: 'venue_lead_statuses',
    numbered: true,
    expandAll: true,
    sections: VENUE_SECTIONS,
  },
  HOST_LEAD: {
    nameField: 'host_name',
    schema: (t) => withSocialLinks(makeHostLeadSchema(t), t),
    statusList: 'host_lead_statuses',
    numbered: true,
    expandAll: false,
    sections: HOST_SECTIONS,
  },
  ECOMM_LEAD: {
    nameField: 'seller_name',
    schema: (t) => withSocialLinks(makeEcommLeadSchema(t), t),
    statusList: 'ecomm_lead_statuses',
    numbered: true,
    expandAll: false,
    sections: ECOMM_SECTIONS,
  },
  CREATOR_LEAD: {
    nameField: 'creator_name',
    schema: makeCreatorLeadSchema,
    statusList: 'creator_lead_statuses',
    numbered: false,
    expandAll: false,
    sections: CREATOR_SECTIONS,
  },
  COMMUNITY_LEAD: {
    nameField: 'community_name',
    schema: makeCommunityLeadSchema,
    statusList: 'community_lead_statuses',
    numbered: false,
    expandAll: false,
    sections: COMMUNITY_SECTIONS,
  },
};
