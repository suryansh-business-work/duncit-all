import { gql } from '@/generated/graphql';

/**
 * A lead's editable fields, whatever its kind: every field the editor shows
 * and sends (KIND_EDITORS), so a save never blanks what was not loaded. Only
 * the read for the lead's kind runs.
 */
export const CrmAppLeadEditDocument = gql(`
  query CrmAppLeadEdit($id: ID!, $venue: Boolean!, $host: Boolean!, $ecomm: Boolean!, $creator: Boolean!, $community: Boolean!) {
    venue: venueLead(id: $id) @include(if: $venue) { id ...VenueEdit }
    host: hostLead(id: $id) @include(if: $host) { id ...HostEdit }
    ecomm: ecommLead(id: $id) @include(if: $ecomm) { id ...EcommEdit }
    creator: creatorLead(id: $id) @include(if: $creator) { id ...CreatorEdit }
    community: communityLead(id: $id) @include(if: $community) { id ...CommunityEdit }
  }
  fragment VenueEdit on VenueLead {
    super_category_id category_ids sub_category_ids venue_name space_type venue_types venue_type_other venue_description capacity_min capacity_max
    city area full_address landmark map_link contacts { name role mobile_number whatsapp_number email }
    event_suitability available_days available_time_slots booking_notice
    pricing_models expected_charges security_deposit gst_applicable invoice_available
    amenities photos videos brochure_url website instagram_link social_links { name url } services_offered { service custom_name description }
    linked_host_ids linked_hosts { id host_name } logo_url remarks
    tags dynamic_values_json lead_source assigned_to assigned_user_id lead_status priority next_follow_up_date
  }
  fragment HostEdit on HostLead {
    super_category_id category_ids sub_category_ids host_name host_type organization_name city area contacts { name role mobile_number whatsapp_number email }
    interests expected_audience_size frequency budget_range revenue_models need_venue need_vendor
    preferred_event_date preferred_day preferred_time_slot website instagram_link social_links { name url } services_offered { service custom_name description }
    community_link community_size past_attendees previous_events_hosted host_intent_scores profile_photo_url notes
    tags dynamic_values_json lead_source assigned_to assigned_user_id lead_status priority next_follow_up_date
  }
  fragment EcommEdit on EcommLead {
    super_category_id category_ids sub_category_ids seller_name brand_name business_type city area contacts { name role mobile_number whatsapp_number email }
    product_categories catalog_size price_range fulfilment_mode monthly_orders
    gst_number gst_applicable website instagram_link social_links { name url } marketplace_links services_offered { service custom_name description }
    profile_photo_url notes
    tags dynamic_values_json lead_source assigned_to assigned_user_id lead_status priority next_follow_up_date
  }
  fragment CreatorEdit on CreatorLead {
    super_category_id creator_name handle primary_platform city area contacts { name role mobile_number whatsapp_number email }
    niches followers_count engagement_rate profile_links collaboration_types rate_card
    website instagram_link social_links { name url } services_offered { service custom_name description }
    profile_photo_url notes
    tags dynamic_values_json lead_source assigned_to assigned_user_id lead_status priority next_follow_up_date
  }
  fragment CommunityEdit on CommunityLead {
    super_category_id community_name community_type platform community_link city area contacts { name role mobile_number whatsapp_number email }
    member_count meetup_frequency interests partnership_interests
    website instagram_link social_links { name url } services_offered { service custom_name description }
    profile_photo_url notes
    tags dynamic_values_json lead_source assigned_to assigned_user_id lead_status priority next_follow_up_date
  }
`);

/** The lists the listing's filters and the Dashboard read: statuses, priorities, super categories. */
export const CrmAppLeadOptionsDocument = gql(`
  query CrmAppLeadOptions {
    crmLeadConfig {
      venue_lead_statuses host_lead_statuses ecomm_lead_statuses creator_lead_statuses
      community_lead_statuses priorities
    }
    categories(filter: { level: SUPER }) { id name is_active }
  }
`);

/** What the editor's pickers offer, the portal's own lists (useCrmConfig and useSuperCategories). */
export const CrmAppLeadEditorListsDocument = gql(`
  query CrmAppLeadEditorLists {
    crmLeadConfig {
      venue_types space_types venue_event_suitability week_days booking_notices
      pricing_models amenities lead_sources venue_lead_statuses host_lead_statuses
      ecomm_lead_statuses creator_lead_statuses community_lead_statuses
      priorities host_types host_interests audience_sizes frequencies revenue_models host_intent_scores
      creator_platforms collaboration_types community_types community_platforms
    }
    categories(filter: { level: SUPER }) { id name is_active sort_order }
  }
`);

/** Every sub-category; the picker keeps those under the picked categories, as the portal's does. */
export const CrmAppSubCategoriesDocument = gql(`
  query CrmAppSubCategories {
    categories(filter: { level: SUB }) { id name parent_id is_active sort_order }
  }
`);

/** The catalogue titles the Services Offered picker offers for a super category and lead kind. */
export const CrmAppLeadServiceOptionsDocument = gql(`
  query CrmAppLeadServiceOptions($filter: CrmServiceOfferedFilter) {
    crmServicesOffered(filter: $filter) { id title category_id sub_category_id }
  }
`);

/** The admin-defined custom fields a lead kind shows. */
export const CrmAppLeadDynamicFieldsDocument = gql(`
  query CrmAppLeadDynamicFields($entity: CrmEntityType) {
    crmDynamicFields(entity: $entity, include_inactive: false) {
      id name label kind options { value label } multi placeholder default_value hint required
    }
  }
`);

/** Host leads to link to a venue, searched on the server and read page by page. */
export const CrmAppHostLeadPickDocument = gql(`
  query CrmAppHostLeadPick($query: TableQueryInput) {
    hostLeadsTable(query: $query) {
      total
      rows { id host_name host_type city lead_status }
    }
  }
`);

/** Active CRM team members matching a name or an email. */
export const CrmAppAssignableUsersDocument = gql(`
  query CrmAppAssignableUsers($search: String, $limit: Int) {
    crmAssignableUsers(search: $search, limit: $limit) { id name email }
  }
`);

/** Which of a lead's phones, emails or website already belong to another lead — the portal's live check. */
export const CrmAppLeadDuplicatesDocument = gql(`
  query CrmAppLeadDuplicates($input: CrmLeadDuplicateCheckInput!) {
    crmLeadDuplicates(input: $input) { field value entity_type lead_id lead_name city }
  }
`);

export const CrmAppCreateVenueLeadDocument = gql(
  `mutation CrmAppCreateVenueLead($input: VenueLeadInput!) { createVenueLead(input: $input) { id } }`,
);
export const CrmAppUpdateVenueLeadDocument = gql(
  `mutation CrmAppUpdateVenueLead($id: ID!, $input: VenueLeadInput!) { updateVenueLead(id: $id, input: $input) { id } }`,
);
export const CrmAppCreateHostLeadDocument = gql(
  `mutation CrmAppCreateHostLead($input: HostLeadInput!) { createHostLead(input: $input) { id } }`,
);
export const CrmAppUpdateHostLeadDocument = gql(
  `mutation CrmAppUpdateHostLead($id: ID!, $input: HostLeadInput!) { updateHostLead(id: $id, input: $input) { id } }`,
);
export const CrmAppCreateEcommLeadDocument = gql(
  `mutation CrmAppCreateEcommLead($input: EcommLeadInput!) { createEcommLead(input: $input) { id } }`,
);
export const CrmAppUpdateEcommLeadDocument = gql(
  `mutation CrmAppUpdateEcommLead($id: ID!, $input: EcommLeadInput!) { updateEcommLead(id: $id, input: $input) { id } }`,
);
export const CrmAppCreateCreatorLeadDocument = gql(
  `mutation CrmAppCreateCreatorLead($input: CreatorLeadInput!) { createCreatorLead(input: $input) { id } }`,
);
export const CrmAppUpdateCreatorLeadDocument = gql(
  `mutation CrmAppUpdateCreatorLead($id: ID!, $input: CreatorLeadInput!) { updateCreatorLead(id: $id, input: $input) { id } }`,
);
export const CrmAppCreateCommunityLeadDocument = gql(
  `mutation CrmAppCreateCommunityLead($input: CommunityLeadInput!) { createCommunityLead(input: $input) { id } }`,
);
export const CrmAppUpdateCommunityLeadDocument = gql(
  `mutation CrmAppUpdateCommunityLead($id: ID!, $input: CommunityLeadInput!) { updateCommunityLead(id: $id, input: $input) { id } }`,
);
