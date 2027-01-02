import type { DiffField } from '@utils/doc-diff';
import type { EntityAuditType } from './entityAudit.model';

/**
 * What the entity change log watches, per entity.
 *
 * These lists ARE the definition of "the record" for reporting: a field that is
 * not here is invisible to the trail, and a field that is here is compared on
 * every write no matter which mutation, portal or job made it. So anything an
 * admin or a partner can edit belongs in it — that is the whole point of the
 * consoles this feeds, where every field of a venue, host, club, club admin and
 * region is editable.
 *
 * Rows that live in their OWN collections (a venue's slots, a club's pods, a
 * region's clubs) are deliberately out: they are not fields of this record and
 * each already has its own list, its own history and its own screen.
 */

/** How one entity's record is found, named and attributed. */
export interface EntityAuditConfig {
  /** Dot-path to the human name shown beside a row, e.g. `venue_name`. */
  labelPath: string;
  /**
   * Dot-path to the account the record BELONGS to, so a partner editing their
   * own venue is recorded as OWNER and anybody else as ADMIN. Omitted for a
   * record nobody owns.
   */
  ownerPath?: string;
  fields: readonly DiffField[];
}

/** Payout details — the same five fields on a venue and on a host. */
const bankFields = (prefix: string): DiffField[] => [
  { path: `${prefix}.payout_method`, label: 'Payout Method' },
  { path: `${prefix}.account_holder_name`, label: 'Account Holder Name' },
  { path: `${prefix}.account_number`, label: 'Account Number' },
  { path: `${prefix}.ifsc_code`, label: 'IFSC Code' },
  { path: `${prefix}.upi_id`, label: 'UPI ID' },
];

/** The banner kit pod banners are made from — the same eight fields on a venue and on a host. */
const bannerKitFields: DiffField[] = [
  { path: 'banner_kit.logo_url', label: 'Banner Kit Logo' },
  { path: 'banner_kit.instagram_handle', label: 'Banner Kit Instagram Handle' },
  { path: 'banner_kit.collab_opt_in', label: 'Banner Kit Collab Posts Allowed' },
  { path: 'banner_kit.photos', label: 'Banner Kit Photos', ordered: true },
  { path: 'banner_kit.event_photos', label: 'Banner Kit Event Photos', ordered: true },
  { path: 'banner_kit.tagline', label: 'Banner Kit Tagline' },
  { path: 'banner_kit.bio', label: 'Banner Kit Bio' },
  { path: 'banner_kit.brand_color', label: 'Banner Kit Brand Colour' },
];

/** Review trail — every application-shaped entity carries the same four. */
const reviewFields: DiffField[] = [
  { path: 'reviewer_notes', label: 'Reviewer Notes' },
  { path: 'submitted_at', label: 'Submitted At' },
  { path: 'approved_at', label: 'Approved At' },
  { path: 'rejected_at', label: 'Rejected At' },
];

const VENUE_FIELDS: readonly DiffField[] = [
  // Identity + lifecycle
  { path: 'venue_no', label: 'Venue ID' },
  { path: 'venue_name', label: 'Venue Name' },
  { path: 'venue_type', label: 'Venue Type' },
  { path: 'status', label: 'Status' },
  { path: 'is_active', label: 'Active' },
  { path: 'step_completed', label: 'Steps Completed' },
  { path: 'owner_user_id', label: 'Owner Account' },

  // What the space is
  { path: 'description', label: 'Description' },
  { path: 'capacity', label: 'Total Capacity' },
  { path: 'capacity_items', label: 'Capacity Breakdown', ordered: true },
  { path: 'offers_food', label: 'Offers Food' },
  { path: 'food_menu', label: 'Food Menu', ordered: true },
  { path: 'food_ordering.enabled', label: 'Food Ordering' },
  { path: 'food_ordering.razorpay_integration_id', label: 'Food Ordering Razorpay Account' },
  { path: 'food_ordering.discount_pct', label: 'Food Order Discount %' },
  { path: 'food_licences.fssai_number', label: 'FSSAI Number' },
  { path: 'food_licences.fssai_document_url', label: 'FSSAI Licence Document' },
  { path: 'food_licences.liquor_licence_number', label: 'Liquor Licence Number' },
  { path: 'food_licences.liquor_document_url', label: 'Liquor Licence Document' },
  { path: 'food_tables', label: 'Food Tables', ordered: true },
  // The staff order screens' logins live in their own collection; venueKitchen.service
  // records each change here as "<email> (password set <when>)" — never the password.
  { path: 'kitchen_screens.OWNER', label: 'Owner Screen Login' },
  { path: 'kitchen_screens.MANAGER', label: 'Manager Screen Login' },
  { path: 'kitchen_screens.CHEF', label: 'Chef Screen Login' },
  { path: 'kitchen_screens.KITCHEN', label: 'Kitchen Screen Login' },
  // Venue Smart (venueDevice / venueTable services): a paired device as "<name> · <role> (…)",
  // a staff table override as "<label>: <status>". Never a pairing code or a device session.
  { path: 'venue_smart.device', label: 'Paired Device' },
  { path: 'venue_smart.table_status', label: 'Table Status Override' },
  { path: 'venue_smart.live_view', label: 'Live Camera View' },
  { path: 'offers_rentals', label: 'Offers Rented Items' },
  { path: 'settings.offers.auto_accept', label: 'Auto-Accept Offers That Meet Minimums' },
  { path: 'rental_items', label: 'Rented Items', ordered: true },
  { path: 'rental_terms_html', label: 'Rental Terms' },
  { path: 'rental_deposit_gst', label: 'GST on Rental Deposits' },
  { path: 'venue_categories', label: 'Categories', ordered: true },
  // The primary category — the mirror of the first entry above.
  { path: 'venue_category.super_category_name', label: 'Super Category' },
  { path: 'venue_category.category_name', label: 'Category' },
  { path: 'venue_category.sub_category_name', label: 'Sub Category' },
  { path: 'amenities', label: 'Amenities' },
  { path: 'facilities', label: 'Facilities' },
  { path: 'security', label: 'Security' },
  { path: 'tags', label: 'Tags' },
  { path: 'cover_image_url', label: 'Cover Image' },
  { path: 'gallery', label: 'Gallery', ordered: true },
  { path: 'videos', label: 'Videos', ordered: true },
  ...bannerKitFields,

  // Where it is
  { path: 'location_id', label: 'Location' },
  { path: 'address_line1', label: 'Address Line 1' },
  { path: 'address_line2', label: 'Address Line 2' },
  { path: 'locality', label: 'Locality' },
  { path: 'city', label: 'City' },
  { path: 'state', label: 'State' },
  { path: 'state_code', label: 'State Code' },
  { path: 'country', label: 'Country' },
  { path: 'country_code', label: 'Country Code' },
  { path: 'postal_code', label: 'Postal Code' },
  { path: 'lat', label: 'Latitude' },
  { path: 'lng', label: 'Longitude' },

  // Paperwork
  { path: 'documents', label: 'Documents', ordered: true },
  { path: 'gstin', label: 'GSTIN' },
  { path: 'tax_profile.registration', label: 'GST Registration' },
  { path: 'tax_profile.category', label: 'GST Business Type' },
  { path: 'tax_profile.room_tariff', label: 'Highest Room Rate' },
  { path: 'tax_profile.specified_premises_opted_in', label: 'Specified Premises Opted In' },
  { path: 'pan', label: 'PAN' },
  ...bankFields('bank_account'),

  // Who runs it
  { path: 'owner_name', label: 'Owner Name' },
  { path: 'owner_email', label: 'Owner Email' },
  { path: 'owner_phone', label: 'Owner Phone' },
  { path: 'owner_dob', label: 'Owner Date of Birth' },
  { path: 'owner_address', label: 'Owner Address' },

  // Money
  { path: 'venue_share_pct', label: 'Venue Share %' },
  { path: 'venue_commission_pct', label: 'Venue Commission %' },
  { path: 'venue_commission_zero', label: 'Venue Commission Set To 0%' },
  { path: 'venue_gst_inclusive', label: 'Offer Price Includes Venue GST' },
  { path: 'venue_commission_inclusive', label: 'Offer Price Includes Duncit Commission' },

  // How it operates
  { path: 'settings.operating_hours.open', label: 'Opens At' },
  { path: 'settings.operating_hours.close', label: 'Closes At' },
  { path: 'settings.weekly_off_days', label: 'Weekly Off Days' },
  { path: 'settings.holidays', label: 'Holidays' },
  { path: 'settings.rules.buffer_minutes', label: 'Buffer Between Slots (min)' },
  { path: 'settings.rules.min_notice_minutes', label: 'Minimum Notice (min)' },
  { path: 'settings.rules.max_advance_days', label: 'Maximum Advance (days)' },
  { path: 'settings.rules.max_bookings_per_slot', label: 'Max Bookings Per Slot' },
  { path: 'settings.rules.allow_instant_booking', label: 'Instant Booking Allowed' },
  { path: 'settings.rules.allow_waitlist', label: 'Waitlist Allowed' },
  { path: 'settings.rules.booking_approval_required', label: 'Booking Approval Required' },
  { path: 'settings.rules.allow_multiple_bookings', label: 'Multiple Bookings Allowed' },
  { path: 'settings.auto_extend.enabled', label: 'Auto-Extend Enabled' },
  { path: 'settings.auto_extend.template_id', label: 'Auto-Extend Template' },
  { path: 'settings.auto_extend.horizon_days', label: 'Auto-Extend Horizon (days)' },
  { path: 'settings.auto_extend.until', label: 'Auto-Extend Until' },
  { path: 'settings.cancellation.reschedule_only', label: 'Reschedule Only' },
  { path: 'settings.cancellation.tiers', label: 'Cancellation Charges', ordered: true },
  { path: 'settings.cancellation.trigger_hours', label: 'Auto-Cancel Trigger (hours)' },
  { path: 'settings.cancellation.refund_tiers', label: 'Auto-Cancel Refund Ladder', ordered: true },

  ...reviewFields,
];

const HOST_FIELDS: readonly DiffField[] = [
  { path: 'host_no', label: 'Host ID' },
  { path: 'user_id', label: 'Host Account' },
  { path: 'full_name', label: 'Full Name' },
  { path: 'email', label: 'Email' },
  { path: 'phone', label: 'Phone' },
  { path: 'dob', label: 'Date of Birth' },
  { path: 'aadhar_number', label: 'Aadhaar Number' },
  { path: 'pan_number', label: 'PAN Number' },
  { path: 'passport_photo_url', label: 'Passport Photo' },
  { path: 'police_verification_url', label: 'Police Verification' },
  { path: 'aadhar_image_url', label: 'Aadhaar Card Image' },
  { path: 'pan_image_url', label: 'PAN Card Image' },
  { path: 'aadhar_required', label: 'Aadhaar Required' },
  { path: 'pan_required', label: 'PAN Required' },
  { path: 'police_verification_required', label: 'Police Verification Required' },
  { path: 'id_documents', label: 'Other ID Documents', ordered: true },
  { path: 'full_address', label: 'Address' },
  ...bankFields('bank_account'),
  { path: 'host_categories', label: 'Operating Categories', ordered: true },
  { path: 'tags', label: 'Tags' },
  ...bannerKitFields,
  { path: 'step_completed', label: 'Steps Completed' },
  { path: 'status', label: 'Status' },
  { path: 'is_active', label: 'Active' },
  ...reviewFields,
];

const CLUB_FIELDS: readonly DiffField[] = [
  { path: 'club_id', label: 'Club Slug' },
  { path: 'club_name', label: 'Club Name' },
  { path: 'club_description', label: 'Description' },
  { path: 'club_feature_images_and_videos', label: 'Cover Media', ordered: true },
  { path: 'club_moments', label: 'Club Moments', ordered: true },
  { path: 'club_whats_app_community_link', label: 'WhatsApp Community Link' },
  { path: 'club_whats_app_announcement_link', label: 'WhatsApp Announcement Link' },
  { path: 'club_whats_app_group_link', label: 'WhatsApp Group Link' },
  { path: 'who_we_are', label: 'Who We Are', ordered: true },
  { path: 'what_we_do', label: 'What We Do', ordered: true },
  { path: 'perks', label: 'Perks', ordered: true },
  { path: 'values', label: 'Values', ordered: true },
  { path: 'faqs', label: 'FAQs', ordered: true },
  { path: 'location_id', label: 'City' },
  { path: 'locality', label: 'Locality' },
  { path: 'super_category_id', label: 'Super Category' },
  { path: 'category_id', label: 'Category' },
  { path: 'host_ids', label: 'Linked Hosts' },
  { path: 'admin_user_ids', label: 'Club Admins' },
  { path: 'is_verified', label: 'Verified' },
  { path: 'is_active', label: 'Active' },
  { path: 'is_hidden', label: 'Hidden' },
  { path: 'hidden_reason', label: 'Hidden Reason' },
];

const CLUB_ADMIN_FIELDS: readonly DiffField[] = [
  { path: 'club_admin_no', label: 'Club Admin ID' },
  { path: 'user_id', label: 'Account' },
  { path: 'full_name', label: 'Full Name' },
  { path: 'email', label: 'Email' },
  { path: 'phone', label: 'Phone' },
  { path: 'super_category_id', label: 'Super Category' },
  { path: 'category_id', label: 'Category' },
  { path: 'sub_category_id', label: 'Sub Category' },
  { path: 'status', label: 'Status' },
  { path: 'is_active', label: 'Active' },
  { path: 'commission_pct', label: 'Commission %' },
  { path: 'aadhar_number', label: 'Aadhaar Number' },
  { path: 'pan_number', label: 'PAN Number' },
  { path: 'passport_photo_url', label: 'Passport Photo' },
  { path: 'aadhar_image_url', label: 'Aadhaar Card Image' },
  { path: 'pan_image_url', label: 'PAN Card Image' },
  { path: 'id_documents', label: 'Other ID Documents', ordered: true },
  ...bankFields('bank_account'),
  { path: 'joined_at', label: 'Joined At' },
  { path: 'request_no', label: 'Meeting Request' },
  { path: 'reviewer_notes', label: 'Reviewer Notes' },
  { path: 'approved_at', label: 'Approved At' },
];

const REGION_FIELDS: readonly DiffField[] = [
  { path: 'region_no', label: 'Region ID' },
  { path: 'region_name', label: 'Region Name' },
  { path: 'manager_user_id', label: 'Regional Club Admin' },
  { path: 'club_admin_user_ids', label: 'Club Admins In Region' },
  { path: 'is_active', label: 'Active' },
];

/**
 * A partner brand. Credentials (ShipRocket password, Razorpay key secret,
 * webhook secrets) are deliberately absent — the trail records that an
 * integration connected or dropped, never the secret that did it.
 */
const BRAND_FIELDS: readonly DiffField[] = [
  { path: 'brand_no', label: 'Brand ID' },
  { path: 'brand_name', label: 'Brand Name' },
  { path: 'status', label: 'Status' },
  { path: 'is_active', label: 'Active' },
  { path: 'live', label: 'Live In Pod Shop' },
  { path: 'integration_waived', label: 'Integration Waived' },
  { path: 'logo_url', label: 'Logo' },
  { path: 'cover_image_url', label: 'Cover Image' },
  { path: 'tagline', label: 'Tagline' },
  { path: 'description', label: 'Description' },
  { path: 'product_categories', label: 'Product Categories' },
  { path: 'website_url', label: 'Website' },
  { path: 'instagram_url', label: 'Instagram' },
  { path: 'contact_person', label: 'Contact Person' },
  { path: 'pod_shop_policy.returns_allowed', label: 'Pod Shop Returns Allowed' },
  { path: 'pod_shop_policy.return_window_days', label: 'Pod Shop Return Window (Days)' },
  { path: 'pod_shop_policy.delivery_fee', label: 'Pod Shop Delivery Fee' },
  { path: 'pod_shop_policy.free_delivery_min', label: 'Pod Shop Free Delivery From' },
  { path: 'pod_shop_policy.commission_returned_on_refund', label: 'Commission Returned On Refund' },
  { path: 'pod_shop_policy.customer_care_phone', label: 'Customer Care Phone' },
  { path: 'pod_shop_policy.customer_care_email', label: 'Customer Care Email' },
  { path: 'contact_email', label: 'Contact Email' },
  { path: 'contact_phone', label: 'Contact Phone' },
  { path: 'registered_business_name', label: 'Registered Business Name' },
  { path: 'gstin', label: 'GSTIN' },
  { path: 'pan', label: 'PAN' },
  { path: 'tan', label: 'TAN' },
  { path: 'address_line1', label: 'Address Line 1' },
  { path: 'city', label: 'City' },
  { path: 'state', label: 'State' },
  { path: 'postal_code', label: 'Postal Code' },
  { path: 'account_holder_name', label: 'Account Holder Name' },
  { path: 'account_number', label: 'Account Number' },
  { path: 'ifsc_code', label: 'IFSC Code' },
  { path: 'upi_id', label: 'UPI ID' },
  { path: 'documents', label: 'Documents', ordered: true },
  { path: 'product_commission_pct', label: 'Commission %' },
  { path: 'product_commission_zero', label: 'Commission Set To 0%' },
  { path: 'shipping_mode', label: 'Shipping Mode' },
  { path: 'integrations.shiprocket.sandbox', label: 'ShipRocket Sandbox Mode' },
  { path: 'integrations.shiprocket.connected', label: 'ShipRocket Connected' },
  { path: 'integrations.shiprocket.message', label: 'ShipRocket Check Result' },
  { path: 'integrations.razorpay.connected', label: 'Razorpay Connected' },
  { path: 'integrations.razorpay.message', label: 'Razorpay Check Result' },
  { path: 'integration_links.shiprocket', label: 'ShipRocket Connection' },
  { path: 'integration_links.razorpay', label: 'Razorpay Connection' },
  { path: 'consent.accepted', label: 'Consent Signed' },
  { path: 'consent.signed_name', label: 'Consent Signed By' },
  { path: 'default_pickup_location_id', label: 'Primary Pickup Address' },
  ...reviewFields,
];

/** Every entity's config, keyed by the type stored on the log row. */
export const ENTITY_AUDIT_CONFIG: Record<EntityAuditType, EntityAuditConfig> = {
  VENUE: { labelPath: 'venue_name', ownerPath: 'owner_user_id', fields: VENUE_FIELDS },
  HOST: { labelPath: 'full_name', ownerPath: 'user_id', fields: HOST_FIELDS },
  CLUB: { labelPath: 'club_name', fields: CLUB_FIELDS },
  CLUB_ADMIN: { labelPath: 'full_name', ownerPath: 'user_id', fields: CLUB_ADMIN_FIELDS },
  REGION: { labelPath: 'region_name', ownerPath: 'manager_user_id', fields: REGION_FIELDS },
  BRAND: { labelPath: 'brand_name', ownerPath: 'owner_user_id', fields: BRAND_FIELDS },
};
