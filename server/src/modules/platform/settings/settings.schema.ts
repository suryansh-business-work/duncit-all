import gql from "graphql-tag";

export const settingsTypeDefs = gql`
  "Where every app reads the current time from."
  enum TimeSource {
    "The server's clock — the default, keeps every device in step."
    SERVER
    "Each device's own clock."
    BROWSER
    "A fixed anchor set by an admin; the clock runs forward from there."
    CUSTOM
  }

  type AppSettings {
    jwt_expires_in: String
    jwt_no_expiry: Boolean!
    date_format: String!
    time_format: String!
    "IANA timezone (e.g. Asia/Kolkata) used to display all dates & times."
    time_zone: String!
    "Where every app reads 'now' from: SERVER, BROWSER or CUSTOM."
    time_source: TimeSource!
    "CUSTOM anchor — the instant the apps' clock should read (ISO)."
    custom_time: String
    "Server's real time when the CUSTOM anchor was saved (ISO)."
    custom_time_set_at: String
    "Minimum age (whole years) required to sign up or save a date of birth."
    min_signup_age: Int!
    "Days a Create-Pod draft is kept (from last save) before auto-deletion."
    draft_retention_days: Int!
    "Max Backout attempts a user gets per pod (each 'Backout in process' counts one)."
    max_backout_attempts: Int!
    "Times a member may cancel their spot on the same FREE pod; once used up the spot stays booked."
    max_free_spot_cancellations: Int!
    "Account Health points deducted from a venue when its owner cancels a pod booked there (0 disables the penalty)."
    venue_cancel_health_penalty: Int!
    "Whether a host must verify an attendee's name and phone over OTP before marking them present by hand. The door scan is proof on its own and is never gated by this."
    attendance_otp_required: Boolean!
    "How many hours after a pod ends its host has to complete it. Past that they can no longer mark attendance and the pod settles with no host earnings."
    pod_complete_timeout_hours: Int!
    ticket_discount_max_pct: Int! @deprecated(reason: "The multi-ticket discount was removed. Always 50.")
    "How many hours after a pod ends the host is emailed and WhatsApped a reminder to complete it."
    pod_complete_reminder_hours: Int!
    "How many hours before a pod starts its attendees are reminded over email and WhatsApp."
    pod_reminder_lead_hours: Int!
    "How many hours before the requested slot a venue still sitting on an unanswered pod slot request is chased."
    venue_slot_reminder_lead_hours: Int!
    "How many hours after a pod ends its guests, host, venue and club admins are asked how it went. 0 asks the moment it ends."
    pod_feedback_delay_hours: Int!
    "How many hours before a pod starts its guests get the short same-day reminder (where and what time). 0 switches it off."
    pod_sameday_reminder_hours: Int!
    "Minutes after a pod checkout is left unpaid when the member is nudged once to finish it. 0 switches it off."
    checkout_nudge_minutes: Int!
    "Whether a cancellation holds its refunds until the pod's start time instead of paying them out at once. Revoking before the start cancels a held refund; the release sweep pays it once the start passes."
    pod_cancel_refund_hold: Boolean!
    "Whether the sweep auto-cancels an upcoming pod whose finances are negative, refunding attendees under the venue's cancellation policy."
    pod_auto_cancel_enabled: Boolean!
    "How many hours before a pod's start the auto-cancel finance check runs."
    pod_auto_cancel_lead_hours: Int!
    "How many hours before a pod's start it is watched for cancellation risk: inside this window a finance-negative pod is flagged and its host and club admins are alerted."
    pod_cancel_risk_window_hours: Int!
    "How often, in hours, the host and club admins of an at-risk pod are re-alerted while the risk stands."
    pod_cancel_risk_alert_hours: Int!
    "How many days ahead a venue is shown its free slots when accepting an Auto Pod."
    auto_pod_slot_window_days: Int!
    "How many days ahead Home's Happening nearby looks: only upcoming pods starting within this many days (1-60) are shown there."
    happening_nearby_days: Int!
    "How many hours after a pod ends its chat is permanently deleted (1-8760)."
    pod_chat_retention_hours: Int!
    "Club chat messages older than this many days are permanently deleted (1-3650)."
    club_chat_retention_days: Int!
    "How many hours an Auto Pod waits for a venue before it leaves venues' lists and expires."
    auto_pod_venue_expiry_hours: Int!
    "How many hours after an Auto Pod is rolled out its venue, host and club admin have to all enrol; past that it is released."
    auto_pod_assignment_expiry_hours: Int!
    "Account Health points a venue or host loses by withdrawing from an Auto Pod (0 disables the penalty)."
    auto_pod_cancel_health_penalty: Int!
    "Account Health points a VENUE loses for filing a Request Change on a pod booked at it (0-10, 0 disables it)."
    venue_change_request_health_penalty: Int!
    "Account Health points a HOST loses for filing a Request Change on a pod they host (0-10, 0 disables it)."
    host_change_request_health_penalty: Int!
    "Account Health points a CLUB ADMIN loses for filing a Request Change on a pod in their club (0-10, 0 disables it)."
    club_admin_change_request_health_penalty: Int!
    "The fewest guests a venue booking offer may be for, when the venue has set no minimum of its own (1-1000)."
    venue_offer_min_guests_default: Int!
    "Hours the other side has to answer a venue booking offer or counter before it expires, when the venue has set no response time of its own (1-720)."
    venue_offer_response_hours_default: Int!
    "Counter offers one venue booking may carry in all (2-20, even), split equally: the host and the venue may each counter half of it."
    venue_offer_max_counters: Int!
    "Minutes between the phone reminders a venue gets while a booking request waits for its answer (15-1440, default 60; 0 sends no reminders). Email and WhatsApp go once, with the request."
    venue_request_reminder_minutes: Int!
    "Minutes left at which a booking request's notification countdown turns from yellow to red (1-1440, default 60)."
    venue_request_urgent_minutes: Int!
    "Minimum Advance Days for Pod Creation: a host's new pod must start at least this many calendar days after today (1-30). A host's own override wins over it."
    pod_min_advance_days: Int!
    "Booking cutoff: hours before a venue-booked pod starts when its paid guests are counted against the host's minimum paid guests. Fewer, and the pod is cancelled with a full refund to every guest and the venue's time freed (1-168, default 24)."
    pod_booking_cutoff_hours: Int!
    "Club Admin host engagement: days without a completed pod before a host is flagged inactive (1-90, default 14)."
    host_inactivity_days: Int!
    "Completed pods per calendar month (admin time zone) that score a host 100%; fewer scores proportionally less (1-100, default 8)."
    host_monthly_pod_target: Int!
    "The engagement statuses a club admin files a host under, in display order. Keys are permanent; labels are editable."
    host_engagement_statuses: [HostEngagementStatus!]!
    "Monthly host performance messages (WhatsApp + email) on or off. Off by default."
    host_performance_notify_enabled: Boolean!
    "Day of the month (1-28, admin time zone) the monthly messages go out for the month before."
    host_performance_notify_day: Int!
    "Send each host their own monthly target, pods and score."
    host_performance_notify_hosts: Boolean!
    "Send each club admin the hosts who are inactive or below the threshold."
    host_performance_notify_club_admins: Boolean!
    "A host scoring below this percent of the target is underperforming (1-100; 100 = any miss)."
    host_underperform_threshold_pct: Int!
    updated_at: String
  }

  "One engagement status a club admin can file a host under (Pod Settings)."
  type HostEngagementStatus {
    "Permanent identity, e.g. NOT_CONTACTED. Never changes once saved."
    key: String!
    label: String!
    "Inactive statuses stay readable on hosts already filed under them but cannot be picked."
    is_active: Boolean!
  }

  "A row of the engagement status editor. Omit key to add a new status (the server derives it from the label)."
  input HostEngagementStatusInput {
    key: String
    label: String!
    is_active: Boolean!
  }

  type PublicAppSettings {
    date_format: String!
    time_format: String!
    "IANA timezone (e.g. Asia/Kolkata) used to display all dates & times."
    time_zone: String!
    "Where every app reads 'now' from: SERVER, BROWSER or CUSTOM."
    time_source: TimeSource!
    "CUSTOM anchor — the instant the apps' clock should read (ISO)."
    custom_time: String
    "Server's real time when the CUSTOM anchor was saved (ISO)."
    custom_time_set_at: String
    "The server's clock at the moment this response was built (ISO). Clients add their own elapsed time to keep it ticking."
    server_time: String!
    "Minimum age (whole years) required to sign up or save a date of birth."
    min_signup_age: Int!
    "Days a Create-Pod draft is kept (from last save) before auto-deletion."
    draft_retention_days: Int!
    "Max Backout attempts a user gets per pod (each 'Backout in process' counts one)."
    max_backout_attempts: Int!
    "Account Health points deducted from a venue when its owner cancels a pod booked there (0 disables the penalty)."
    venue_cancel_health_penalty: Int!
    "Whether a host must verify an attendee's name and phone over OTP before marking them present by hand. The door scan is proof on its own and is never gated by this."
    attendance_otp_required: Boolean!
    "How many hours after a pod ends its host has to complete it. Past that the host can no longer mark attendance and the pod settles with no host earnings."
    pod_complete_timeout_hours: Int!
    ticket_discount_max_pct: Int! @deprecated(reason: "The multi-ticket discount was removed. Always 50.")
    "How many days ahead Home's Happening nearby looks: only upcoming pods starting within this many days (1-60) are shown there."
    happening_nearby_days: Int!
  }

  type PublicClientConfig {
    google_client_id: String!
    "Google sign-in on the Android app — its Android OAuth client. Blank: the app falls back to google_client_id."
    google_android_client_id: String!
    "Google sign-in on the iOS app — its iOS OAuth client. Blank: the app falls back to google_client_id."
    google_ios_client_id: String!
    google_maps_api_key: String!
    "Sign in with Apple on the iOS app — its App ID. Blank: the iOS app offers no Apple button."
    apple_bundle_id: String!
    "Sign in with Apple on the web flow (mWeb, Android, native web) — its Services ID. Blank: those doors offer no Apple button."
    apple_services_id: String!
    "The Return URL mWeb hands Apple's web SDK, as registered under the Services ID."
    apple_web_redirect_uri: String!
    "Where Apple posts the web flow's answer for the Android app and native web: <server>/apple/callback."
    apple_relay_url: String!
    "The Apple Developer Team ID (Tech → Environment → Sign in with Apple), trimmed; blank when unset. mWeb's build writes it into apple-app-site-association so iOS opens mWeb links in the app."
    apple_team_id: String!
    "Truecaller on the Android app — its OAuth client ID. Blank: the Android app offers no Truecaller button."
    truecaller_android_client_id: String!
    "Truecaller on the iOS app and mobile web — the partner app key. Blank: those doors offer no Truecaller button."
    truecaller_app_key: String!
    "The universal link Truecaller hands the iOS app back on."
    truecaller_ios_app_link: String!
    "The name the mobile-web Truecaller sheet shows."
    truecaller_partner_name: String!
    "SHA-256 fingerprints of the Android app's signing certificates, comma separated (Tech → Google Play → App Links SHA-256 fingerprints); blank when unset. mWeb's build writes them into /.well-known/assetlinks.json so Android opens mWeb links in the app."
    android_app_links_sha256: String!
    "Remotion company licence key Reel Studio renders under (Tech → Remotion); blank when unset."
    remotion_license_key: String!
    "The server behind the Duncit CRM app's demo workspace (sample data only, for app store reviewers); blank when there is none, and the app then offers no demo workspace."
    crm_demo_server_url: String!
    "This environment's Partner app origin (partners-app.duncit.com on production), no trailing slash. mWeb and the native app open Partner-only pages here, so staging never sends a partner to production."
    partners_url: String!
    "The Android apps' google-services.json (Tech → Environment → Mobile push), client values only; blank when unset. The Android builds compile it in."
    firebase_google_services_json: String!
  }

  """
  Every Duncit website, app and console address this environment links to, no
  trailing slash: Tech → Environment → Product Domains, then the server's own
  setting, then the environment's default (staging twins on staging). mWeb,
  the portals, the pet store and the websites' builds read these instead of a
  domain baked into their bundle.
  """
  type PublicDomains {
    main_site_url: String!
    mweb_url: String!
    earnwith_url: String!
    partners_site_url: String!
    partners_app_url: String!
    ads_site_url: String!
    ads_portal_url: String!
    ecomm_url: String!
    admin_url: String!
    tech_url: String!
    marketing_url: String!
    finance_url: String!
    loyalty_url: String!
    support_url: String!
  }

  input UpdateAppSettingsInput {
    jwt_expires_in: String
    jwt_no_expiry: Boolean
    date_format: String
    time_format: String
    time_zone: String
    time_source: TimeSource
    "CUSTOM anchor (ISO). Saving it stamps custom_time_set_at server-side."
    custom_time: String
    "Minimum age to use the app, in whole years (1-120)."
    min_signup_age: Int
    "Days a Create-Pod draft is kept before auto-deletion (min 1)."
    draft_retention_days: Int
    "Max Backout attempts a user gets per pod (min 1)."
    max_backout_attempts: Int
    "Times a member may cancel their spot on the same FREE pod (min 1)."
    max_free_spot_cancellations: Int
    "Account Health points deducted from a venue when its owner cancels a pod booked there (0-100, 0 disables the penalty)."
    venue_cancel_health_penalty: Int
    "Whether a host must verify an attendee's name and phone over OTP before marking them present by hand. The door scan is proof on its own and is never gated by this."
    attendance_otp_required: Boolean
    "How many hours after a pod ends its host has to complete it (1-8760)."
    pod_complete_timeout_hours: Int
    ticket_discount_max_pct: Int @deprecated(reason: "The multi-ticket discount was removed. Ignored.")
    "How many hours after a pod ends the host is reminded to complete it (1-8760)."
    pod_complete_reminder_hours: Int
    "How many hours before a pod starts its attendees are reminded (1-8760)."
    pod_reminder_lead_hours: Int
    "How many hours before the requested slot an unanswered venue slot request is chased (1-8760)."
    venue_slot_reminder_lead_hours: Int
    "How many hours after a pod ends everyone who was there is asked how it went (0-8760)."
    pod_feedback_delay_hours: Int
    "How many hours before a pod starts its guests get the same-day reminder (0-23, 0 is off)."
    pod_sameday_reminder_hours: Int
    "Minutes after an unpaid pod checkout the member is nudged (0-1440, 0 is off)."
    checkout_nudge_minutes: Int
    "Whether a cancellation holds its refunds until the pod's start time instead of paying them out at once."
    pod_cancel_refund_hold: Boolean
    "Whether the sweep auto-cancels an upcoming pod whose finances are negative, refunding attendees under the venue's cancellation policy."
    pod_auto_cancel_enabled: Boolean
    "How many hours before a pod's start the auto-cancel finance check runs (1-8760)."
    pod_auto_cancel_lead_hours: Int
    "How many hours before a pod's start it is watched for cancellation risk (1-8760)."
    pod_cancel_risk_window_hours: Int
    "How often, in hours, the host and club admins of an at-risk pod are re-alerted (1-168)."
    pod_cancel_risk_alert_hours: Int
    "How many days ahead a venue is shown its free slots when accepting an Auto Pod (1-60)."
    auto_pod_slot_window_days: Int
    "How many days ahead Home's Happening nearby looks (1-60)."
    happening_nearby_days: Int
    "How many hours after a pod ends its chat is permanently deleted (1-8760)."
    pod_chat_retention_hours: Int
    "Club chat messages older than this many days are permanently deleted (1-3650)."
    club_chat_retention_days: Int
    "How many hours an Auto Pod waits for a venue before it leaves venues' lists and expires (1-720)."
    auto_pod_venue_expiry_hours: Int
    "How many hours after an Auto Pod is rolled out its venue, host and club admin have to all enrol before it is released (1-720)."
    auto_pod_assignment_expiry_hours: Int
    "Account Health points a venue or host loses by withdrawing from an Auto Pod (0-100, 0 disables the penalty)."
    auto_pod_cancel_health_penalty: Int
    "Account Health points a venue loses for filing a Request Change (0-10, 0 disables it)."
    venue_change_request_health_penalty: Int
    "Account Health points a host loses for filing a Request Change (0-10, 0 disables it)."
    host_change_request_health_penalty: Int
    "Account Health points a club admin loses for filing a Request Change (0-10, 0 disables it)."
    club_admin_change_request_health_penalty: Int
    "The fewest guests a venue booking offer may be for, when the venue set none (1-1000)."
    venue_offer_min_guests_default: Int
    "Hours to answer a venue booking offer or counter, when the venue set none (1-720)."
    venue_offer_response_hours_default: Int
    "Counter offers per venue booking in all (2-20; an odd number rounds down), split equally between the host and the venue."
    venue_offer_max_counters: Int
    "Minutes between booking request phone reminders, 15-1440; 0 sends none (an out-of-range number is held to the nearest end)."
    venue_request_reminder_minutes: Int
    "Minutes left at which the booking request countdown turns red, 1-1440 (held to the nearest end)."
    venue_request_urgent_minutes: Int
    "Minimum Advance Days for Pod Creation, 1-30 (an out-of-range number is held to the nearest end)."
    pod_min_advance_days: Int
    "Booking cutoff in hours before the pod starts, 1-168 (an out-of-range number is held to the nearest end)."
    pod_booking_cutoff_hours: Int
    "Days without a completed pod before a host is inactive, 1-90 (held to the nearest end)."
    host_inactivity_days: Int
    "Monthly completed-pod target per host, 1-100 (held to the nearest end)."
    host_monthly_pod_target: Int
    "The whole status list in display order. A stored key left out is kept, switched off; at least one must stay active."
    host_engagement_statuses: [HostEngagementStatusInput!]
    host_performance_notify_enabled: Boolean
    "1-28 (held to the nearest end)."
    host_performance_notify_day: Int
    host_performance_notify_hosts: Boolean
    host_performance_notify_club_admins: Boolean
    "1-100 (held to the nearest end)."
    host_underperform_threshold_pct: Int
  }

  type FeatureFlag {
    id: ID!
    key: String!
    name: String!
    description: String
    enabled: Boolean!
    is_system: Boolean!
    "The group flag this one sits under (its key); null for a group or a loose flag."
    parent_key: String
    "On right now: this flag's own switch AND its group's."
    effective_enabled: Boolean!
    created_at: String
    updated_at: String
  }

  "A partner studio whose Studio options each have a feature flag (Brand Studio is ECOMM)."
  enum StudioFlagStudio {
    VENUE
    HOST
    ECOMM
    CLUB
  }

  type PublicFeatureFlag {
    key: String!
    "The effective state: this flag's own switch AND its group's."
    enabled: Boolean!
    "The group flag this one sits under; null for a group or a loose flag."
    parent_key: String
  }

  "Server-side table page for the shared table engine (featureFlagsTable)."
  type FeatureFlagTablePage {
    rows: [FeatureFlag!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  input CreateFeatureFlagInput {
    key: String!
    name: String!
    description: String
    enabled: Boolean
    "Key of the group flag to put this one under; omit or null for none."
    parent_key: String
  }

  input UpdateFeatureFlagInput {
    name: String
    description: String
    enabled: Boolean
    "Key of the group flag to move this one under; null for none, omit to keep it."
    parent_key: String
  }

  """
  One flag from an exported JSON file. There is no id: an export is moved
  BETWEEN environments, where ids mean nothing, so a flag is matched on the
  thing that names it — its key.
  """
  input ImportFeatureFlagInput {
    key: String!
    name: String!
    description: String
    enabled: Boolean
    "Key of its group flag. Ignored for system flags, whose group is fixed."
    parent_key: String
  }

  """
  What an import did. Flags are reported by key so an operator can see which
  features the file switched, and skipped keys say what the file asked for
  that could not be applied (a flag with no key or no name).
  """
  type FeatureFlagImportResult {
    created: [String!]!
    updated: [String!]!
    skipped: [String!]!
  }

  """
  A festive window. While the app clock sits inside [starts_at, ends_at] the
  apps swap in this occasion's icons. The slug doubles as the folder name the
  native app loads its pre-bundled icons from.
  """
  type OccasionalIcon {
    slug: String!
    label: String!
    starts_at: String!
    ends_at: String!
    "Server-hosted icon. Native prefers its bundled copy for this slug."
    icon_url: String!
    """
    Which bundled fallback-icon NAME renders when icon_url is blank or fails
    to load — one of @duncit/fallback-icons FALLBACK_ICON_NAMES.
    """
    fallback_icon: String!
    is_active: Boolean!
    "Higher wins when windows overlap, so a campaign can sit over a season."
    sort_order: Int!
  }

  input OccasionalIconInput {
    slug: String!
    label: String
    starts_at: String!
    ends_at: String!
    icon_url: String
    fallback_icon: String
    is_active: Boolean
    sort_order: Int
  }

  "One media item in the global Pod Shop top slider (image or video)."
  type PodShopSliderMedia {
    url: String!
    type: CategoryMediaType!
    order: Int!
    "Optional overlay copy + call-to-action shown on the Pod Shop hero slide."
    heading: String!
    subheading: String!
    cta_label: String!
    cta_url: String!
  }

  input PodShopSliderMediaInput {
    url: String!
    type: CategoryMediaType
    order: Int
    heading: String
    subheading: String
    cta_label: String
    cta_url: String
  }

  "LOCAL = the apps' bundled @duncit/auth-tokens; SERVER = Branding's theme tokens laid over them."
  enum ThemeTokenSource {
    LOCAL
    SERVER
  }

  "The mode members see before they choose one: fixed light, fixed dark, or follow the device."
  enum ColorModeDefault {
    LIGHT
    DARK
    SYSTEM
  }

  """
  One colour mode of the app theme, key for key the same as @duncit/auth-tokens'
  ModeColors. Values are CSS colour strings (#hex or rgb/rgba); blank keeps the
  bundled value.
  """
  type ThemeModeTokens {
    bg: String!
    surface: String!
    soft: String!
    ink: String!
    muted: String!
    border: String!
    inputBorder: String!
    primary: String!
    primaryHover: String!
    primaryActive: String!
    onPrimary: String!
    accent: String!
    onAccent: String!
    brand: String!
    success: String!
    warning: String!
    error: String!
    info: String!
    onSemantic: String!
  }

  input ThemeModeTokensInput {
    bg: String
    surface: String
    soft: String
    ink: String
    muted: String
    border: String
    inputBorder: String
    primary: String
    primaryHover: String
    primaryActive: String
    onPrimary: String
    accent: String
    onAccent: String
    brand: String
    success: String
    warning: String
    error: String
    info: String
    onSemantic: String
  }

  type Branding {
    app_name: String!
    logo_url: String!
    primary_color: String!
    support_email: String!
    support_phone: String!
    mweb_favicon_url: String!
    mweb_logo_url: String!
    mweb_splash_url: String!
    mweb_splash_type: String!
    "The splash on a wide screen (an unfolded phone, a tablet); empty keeps mweb_splash_url."
    mweb_splash_fold_url: String!
    mweb_splash_fold_type: String!
    mobile_favicon_url: String!
    mobile_logo_url: String!
    mobile_splash_url: String!
    mobile_splash_type: String!
    "The splash on a wide screen (an unfolded phone, a tablet); empty keeps mobile_splash_url."
    mobile_splash_fold_url: String!
    mobile_splash_fold_type: String!
    portals_favicon_url: String!
    portals_logo_url: String!
    portals_splash_url: String!
    portals_splash_type: String!
    venues_card_video_url: String!
    """
    The backdrop behind the sign-in and sign-up screens, as two independent
    switches. With both off the apps keep their bundled animated gradient,
    which is what a database nobody has touched already answers. Video wins
    when both are on and both carry a URL.
    """
    login_background_image_enabled: Boolean!
    login_background_image_url: String!
    login_background_video_enabled: Boolean!
    login_background_video_url: String!
    "The global backdrops behind the launch waitlist page of every city not launched yet; a city can override any field."
    launch_media: LaunchPageMedia!
    mobile_font_family: String!
    mweb_font_family: String!
    portals_font_family: String!
    website_header_logo_url: String!
    website_footer_logo_url: String!
    website_favicon_url: String!
    android_app_url: String!
    ios_app_url: String!
    "Terms & Conditions page the sign-in / sign-up screens link to (never blank)."
    terms_url: String!
    "Privacy Policy page the sign-in / sign-up screens link to (never blank)."
    privacy_url: String!
    home_all_vibe_icon_url: String!
    "The All tab's icon in dark mode and while the tab is selected; blank = use home_all_vibe_icon_url (the light-mode one)."
    home_all_vibe_icon_dark_url: String!
    "The All tab's one-colour line icon (white on transparent PNG) the apps tint to the colour theme; blank = use home_all_vibe_icon_url."
    home_all_vibe_line_icon_url: String! @deprecated(reason: "Use home_all_vibe_icon_url (light mode) and home_all_vibe_icon_dark_url (dark mode).")
    "Icon placement + size for the home All tab (null means the default TOP 40x40 look)."
    home_all_vibe_icon_layout: CategoryIconLayout
    "When true, the home vibe tabber shows every category (even ones with no pods); false shows only categories that have pods."
    home_show_all_vibe_categories: Boolean!
    "Heading over the home vibe (category) filter; empty falls back to each client's bundled copy."
    home_vibe_heading: String!
    "Sub-heading under the vibe heading; empty falls back to each client's bundled copy."
    home_vibe_subheading: String!
    home_header_tagline: String!
    app_latest_version: String!
    """
    Oldest mobile build still allowed in. Set by hand once a release is live in
    the stores — unlike app_latest_version, which moves on every deploy. Blank
    means nothing is blocked.
    """
    app_min_supported_version: String!
    "Where mWeb and the native app read their colour tokens from."
    theme_token_source: ThemeTokenSource!
    "Light-mode colour tokens; a blank token keeps the app's bundled value."
    theme_tokens_light: ThemeModeTokens!
    "Dark-mode colour tokens; a blank token keeps the app's bundled value."
    theme_tokens_dark: ThemeModeTokens!
    "The colour theme members see before choosing in Sidebar → Appearance (violet, duncitRed, coral, saffron, emerald, teal, ocean, indigo, berry)."
    default_color_theme: String!
    "The mode members see before choosing in Sidebar → Appearance."
    default_color_mode: ColorModeDefault!
    "The colour themes the picker offers, in catalogue order; empty offers every theme. The default theme is always offered."
    enabled_color_themes: [String!]!
    "Picture on the home 'Host your own pod' card (mWeb + member app); blank shows the card without one."
    home_host_cta_image_url: String!
    "Map picture behind the home 'Discover pods near you' card (mWeb + member app); blank shows the plain card."
    home_discover_card_image_url: String!
    "Global Pod Shop top slider — admin-managed image/video media (products portal)."
    pod_shop_slider: [PodShopSliderMedia!]!
    "Festive icon windows; the app clock picks which one is active."
    occasional_icons: [OccasionalIcon!]!
    updated_at: String
  }

  type AppVersionInfo {
    "Newest released version. Moves on every deploy — informational only."
    latest_version: String!
    """
    Oldest build still allowed in; what the force-update gate compares against.
    Blank means nothing is blocked, which is the state a fresh database is in.
    """
    min_supported_version: String!
    android_store_url: String!
    ios_store_url: String!
  }

  input UpdateBrandingInput {
    app_name: String
    logo_url: String
    primary_color: String
    support_email: String
    support_phone: String
    mweb_favicon_url: String
    mweb_logo_url: String
    mweb_splash_url: String
    mweb_splash_type: String
    mweb_splash_fold_url: String
    mweb_splash_fold_type: String
    mobile_favicon_url: String
    mobile_logo_url: String
    mobile_splash_url: String
    mobile_splash_type: String
    mobile_splash_fold_url: String
    mobile_splash_fold_type: String
    portals_favicon_url: String
    portals_logo_url: String
    portals_splash_url: String
    portals_splash_type: String
    venues_card_video_url: String
    login_background_image_enabled: Boolean
    login_background_image_url: String
    login_background_video_enabled: Boolean
    login_background_video_url: String
    launch_media: LaunchPageMediaInput
    mobile_font_family: String
    mweb_font_family: String
    portals_font_family: String
    website_header_logo_url: String
    website_footer_logo_url: String
    website_favicon_url: String
    android_app_url: String
    ios_app_url: String
    terms_url: String
    privacy_url: String
    home_all_vibe_icon_url: String
    home_all_vibe_icon_dark_url: String
    home_all_vibe_line_icon_url: String
    home_all_vibe_icon_layout: CategoryIconLayoutInput
    home_show_all_vibe_categories: Boolean
    home_vibe_heading: String
    home_vibe_subheading: String
    home_header_tagline: String
    app_latest_version: String
    app_min_supported_version: String
    theme_token_source: ThemeTokenSource
    theme_tokens_light: ThemeModeTokensInput
    theme_tokens_dark: ThemeModeTokensInput
    "A theme id from the catalogue; blank resets to violet."
    default_color_theme: String
    "Null resets to DARK."
    default_color_mode: ColorModeDefault
    "Theme ids to offer; an empty list offers every theme. An unknown id is refused."
    enabled_color_themes: [String!]
    home_host_cta_image_url: String
    home_discover_card_image_url: String
  }

  extend type Query {
    appSettings: AppSettings!
    publicAppSettings: PublicAppSettings!
    publicClientConfig: PublicClientConfig!
    "Every product domain this environment links to. Public, no sign-in."
    publicDomains: PublicDomains!
    featureFlags: [FeatureFlag!]!
    featureFlagsTable(query: TableQueryInput): FeatureFlagTablePage!
    featureFlag(key: String!): FeatureFlag
    publicFeatureFlags: [PublicFeatureFlag!]!
    """
    One studio's option flags in Studio menu order: each shows or hides that
    option in the Partner app, mobile web and the mobile app. Read from the
    studio's staff console (Venues, Hosts, Club Admins, Products) and Tech.
    """
    studioOptionFlags(studio: StudioFlagStudio!): [FeatureFlag!]!
    branding: Branding!
    """
    The pictures of a studio app's Getting started slides (Admin > Login
    Pages), in order. Public: the login screen asks before anyone signs in. An
    empty list means the app shows the pictures it ships with. Only the studio
    apps (VENUE, HOST, CLUB, BRAND, GIG) have one.
    """
    studioLoginSlides(app: AppBuildApp!): StudioLoginSlides!
    """
    A studio app's own login image and video (Admin > Login Pages). Public: the
    login screen asks before anyone signs in. With both switches off the app
    shows the picture it ships with; a video wins when both are on. Only the
    studio apps (VENUE, HOST, CLUB, BRAND, GIG) have one.
    """
    studioLoginBackground(app: AppBuildApp!): StudioLoginBackground!
    """
    A studio app's own boot splash (Admin > Branding). Public: it is drawn
    before anyone signs in. Blank addresses mean the app shows its own mark on
    the brand colour. Only the studio apps (VENUE, HOST, CLUB, BRAND, GIG) have
    one.
    """
    studioSplash(app: AppBuildApp!): StudioSplash!
    """
    The pictures behind the member app's intro slides (Admin > Login Pages >
    Duncit), in slide order: https:// addresses, at most 3. Public: the intro is
    shown before anyone signs in. An empty list means the slides have no picture.
    """
    memberIntroSlides: [String!]!
    appVersionInfo: AppVersionInfo!
  }

  "One studio app's login image and video: two switches, each with its asset."
  type StudioLoginBackground {
    app: AppBuildApp!
    login_background_image_enabled: Boolean!
    "An https:// address, or empty."
    login_background_image_url: String!
    login_background_video_enabled: Boolean!
    "An https:// address, or empty."
    login_background_video_url: String!
  }

  input StudioLoginBackgroundInput {
    login_background_image_enabled: Boolean!
    "An https:// address, or empty."
    login_background_image_url: String!
    login_background_video_enabled: Boolean!
    "An https:// address, or empty."
    login_background_video_url: String!
  }

  "One studio app's boot splash."
  type StudioSplash {
    app: AppBuildApp!
    "An https:// address, or empty."
    splash_url: String!
    "IMAGE or VIDEO."
    splash_type: String!
    "The splash on a wide screen (an unfolded phone, a tablet); empty keeps splash_url."
    splash_fold_url: String!
    splash_fold_type: String!
  }

  input StudioSplashInput {
    "An https:// address, or empty."
    splash_url: String!
    "IMAGE or VIDEO."
    splash_type: String!
    "An https:// address, or empty."
    splash_fold_url: String!
    "IMAGE or VIDEO."
    splash_fold_type: String!
  }

  "One studio app's Getting started pictures."
  type StudioLoginSlides {
    app: AppBuildApp!
    "https:// picture addresses, in slider order. Empty = the app's own pictures."
    image_urls: [String!]!
  }

  extend type Mutation {
    updateAppSettings(input: UpdateAppSettingsInput!): AppSettings!
    createFeatureFlag(input: CreateFeatureFlagInput!): FeatureFlag!
    updateFeatureFlag(
      flag_id: ID!
      input: UpdateFeatureFlagInput!
    ): FeatureFlag!
    setFeatureFlag(flag_id: ID!, enabled: Boolean!): FeatureFlag!
    deleteFeatureFlag(flag_id: ID!): Boolean!
    """
    Show (enabled true) or hide (false) one Studio option in the Partner app,
    mobile web and the mobile app. The key must be one of this studio's option
    flags (studioOptionFlags); any other key is refused.
    """
    setStudioOptionFlag(studio: StudioFlagStudio!, key: String!, enabled: Boolean!): FeatureFlag!

    """
    Restore flags from an exported JSON file, matching on key: a key this
    server already has is switched to the file's state, a new one is created.

    System flags are updated like any other — their key is seeded on boot, so
    the file only carries whether the feature is on, never the seeding itself.
    """
    importFeatureFlags(
      flags: [ImportFeatureFlagInput!]!
    ): FeatureFlagImportResult!
    updateBranding(input: UpdateBrandingInput!): Branding!
    "Replace the global Pod Shop slider media (managed from the products portal)."
    updatePodShopSlider(input: [PodShopSliderMediaInput!]!): [PodShopSliderMedia!]!
    """
    Replace a studio app's Getting started pictures (Admin > Login Pages), in the order
    given: at most 8, each an https:// address. An empty list puts back the
    pictures the app ships with.
    """
    updateStudioLoginSlides(app: AppBuildApp!, image_urls: [String!]!): StudioLoginSlides!
    "Replace a studio app's login image and video (Admin > Login Pages)."
    updateStudioLoginBackground(app: AppBuildApp!, input: StudioLoginBackgroundInput!): StudioLoginBackground!
    "Replace a studio app's boot splash (Admin > Branding)."
    updateStudioSplash(app: AppBuildApp!, input: StudioSplashInput!): StudioSplash!
    """
    Replace the member app's intro slide pictures (Admin > Login Pages >
    Duncit), in slide order: at most 3, each an https:// address. An empty list
    removes them.
    """
    updateMemberIntroSlides(image_urls: [String!]!): [String!]!
    "Replace the occasional-icon windows (Marketing → Occasions → App icons)."
    updateOccasionalIcons(input: [OccasionalIconInput!]!): [OccasionalIcon!]!
  }
`;
