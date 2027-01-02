import type { typeDefsByModule } from '@modules/index';

/**
 * Where every GraphQL module's tools are filed.
 *
 * A category is a group of tools an AI client sees together; an endpoint (see
 * endpoints.ts) is a set of categories served at one connector URL. The map
 * below is keyed by the module's own typeDefs export, and typed against the
 * whole module list — so a module added to the API without a line here does
 * not compile, and no field ever reaches the catalog unfiled.
 *
 * `null` keeps a module out entirely: sign-in, OTPs, captchas, secrets and
 * credentials are things a person does, never an AI acting for them.
 */

export const MCP_CATEGORIES = [
  { key: 'users', label: 'Users & access', description: 'Accounts, roles, verification, account health, approvals and portal access.' },
  { key: 'account', label: 'My account', description: "The signed-in member's own profile, preferences, privacy, blocks, contacts, addresses and notifications." },
  { key: 'platform', label: 'Platform', description: 'Settings, locations, pop-ups, change logs, background jobs, uploads, email validation and console layout.' },
  {
    key: 'uploads',
    label: 'Uploads',
    description:
      'Every file uploaded anywhere (images, videos, documents, reel exports, app builds) with who uploaded it, when and from where: the dashboard, folder browser, file history and AI scan, upload links, imports from a public link, deletes, rescans and the ImageKit backfill.',
  },
  { key: 'localization', label: 'Localization', description: 'Locales and every user-facing string.' },
  { key: 'pods', label: 'Pods', description: 'Pods end to end: create, edit, join, members, attendance, tickets, change requests, auto pods, drafts, ideas, history and search.' },
  { key: 'clubs', label: 'Clubs', description: 'Clubs, regions, club admins and their slot and event requests, and each club’s hosts with their monthly performance and engagement status.' },
  { key: 'venues', label: 'Venues', description: 'Venues, slots, offers, rentals, food menus, partner requests, venue chats, and the Venue Kit plan and its interested venues.' },
  { key: 'hosts', label: 'Hosts', description: 'Hosts and host applications.' },
  { key: 'finance', label: 'Finance', description: 'Payments, failed payments and their refunds, payouts, settlements, coupons, expenses, wallets and the pod calculator.' },
  { key: 'loyalty', label: 'Loyalty', description: 'Duncit Coin, Refer & Earn referrals, Smart Incentive, commission offers for hosts and venues, coupons, virtual gift cards and printed (physical) gift cards.' },
  { key: 'employee', label: 'Employee', description: 'Employee expense claims, your own monthly targets (read them and submit your completion and achievements) and your own HR record (read it and update your contact details).' },
  { key: 'partner-brand', label: 'Partner brands', description: 'Partner Brand products, inventory, reviews, pod-shop carts, orders and returns (partners-app.duncit.com/ecomm-brand).' },
  { key: 'ecomm-store', label: 'E-commerce store', description: 'The pet store at ecomm.duncit.com — its catalogue, orders and shipping. Separate from partner brands.' },
  { key: 'engagement', label: 'Engagement', description: 'Member referral codes, leaderboard, membership, badges and posts.' },
  {
    key: 'partner-engagement',
    label: 'Partner engagement',
    description:
      'The Engagement console: every onboarded host, venue, club admin and Partner Brand with their pods, units sold, last activity, clickstream, app errors, tickets and calls; the dashboard, logging and placing calls, sending partners to a Marketing audience, and when a partner counts as inactive.',
  },
  { key: 'challenges', label: 'Challenges', description: 'Challenges, challenge tools and pod challenges.' },
  { key: 'gig-jobs', label: 'Gig jobs', description: 'Gigs, freelancers and their interests.' },
  { key: 'ai', label: 'AI', description: 'The AI portal dashboard, AI features, the prompt library, usage, monitoring, automations and the Agent.' },
  { key: 'workflows', label: 'Workflows', description: 'Workflows that do repeated Duncit work by themselves: build and change them step by step, run, pause, stop, retry and take back runs, schedules, approvals, AI decisions and lessons, ratings and insights.' },
  { key: 'website', label: 'Website & CMS', description: 'Website content, navigation, reels, CMS pages, public pages and newsletter.' },
  { key: 'hr', label: 'HR', description: 'Job applications, the team structure (seats, salary, share links), employee records (hire, job changes, pay revisions, bank details, exits, rehires and the worker history, linked to each person’s monthly targets) and HR settings.' },
  { key: 'legal', label: 'Legal', description: 'Policies, acceptances, legal documents, contracts, grievances and account health appeals.' },
  { key: 'support', label: 'Support', description: 'FAQs, tickets and support chats.' },
  { key: 'moderation', label: 'Moderation', description: 'Content moderation and user reports.' },
  { key: 'crm', label: 'CRM', description: 'Leads, communication logs, call prompts, email verification, reminders, surveys and WhatsApp leads.' },
  { key: 'onboarding', label: 'Onboarding', description: 'Strategic Onboarding (who the CRM and the onboarded partners already have near a host, venue or lead, from Google Maps and fixed rules), External Lead Discovery (optional AI research for new ones), onboarding meetings, intros, lead surveys, external (duncit.com) surveys with their responses, dashboard and logs, and the onboarding team questions and answers.' },
  { key: 'communications', label: 'Communications', description: 'Email templates and logs, mail automation, WhatsApp templates and campaigns, SMS, Slack, and CRM calls: every call with its carrier (Twilio or Vobiz), cost and recording, the AI agent latency, each call timeline, and the Vobiz balance and call records.' },
  { key: 'marketing', label: 'Marketing', description: 'Marketing, short links, social publishing, Reel Studio, Google Drive (connected accounts, My Drive, Shared with me, Shared Drives, search, folder trees, stats, duplicates, upload, rename, move, copy, share, trash, download, diagnostics and import into the Media Library) and Instagram lead search and outreach.' },
  { key: 'analytics', label: 'Analytics', description: 'Product and entity analytics, App Insights (Google Play and App Store statistics), analytics mails, alerts and Google Analytics.' },
  {
    key: 'clickstream',
    label: 'Clickstream & Behaviour',
    description:
      'What people do in the Duncit apps, mWeb and the CRM app: overview, events, user activity (audited, with a reason), journeys, interests, ignored content, component and screen performance, funnels, drop-off, frustration, heatmaps, sessions and replays, simulator reconstruction, behaviour insights, storage, bulk deletion (dry run first), retention, scheduled jobs, audit logs and the runtime switches, including the emergency kill switch.',
  },
  { key: 'targets', label: 'Targets', description: 'The Growth Calculator (preview, save, edit, duplicate and delete growth and revenue target calculations) and monthly employee targets: assign goals, track and review submissions, and the month-end reminder settings, plus the dashboard summary (the current month targets by status, the review queue and the newest growth plan).' },
  { key: 'logs', label: 'Logs & monitoring', description: 'Telemetry, status reports and the GraphQL monitor.' },
  { key: 'tech', label: 'Tech & infrastructure', description: 'Server info, packages, backups, DNS, SSL, ports, Cloudflare, rate limits and the seven mobile applications (Duncit, Duncit CRM and the five studio apps: Venue Studio, Host Studio, Club Admin Studio, Brand Studio and Gig Jobs): builds, testing, releases, store listings, signing and private distribution.' },
  {
    key: 'openwa',
    label: 'OpenWA (WhatsApp gateway)',
    description:
      'Every capability of the OpenWA WhatsApp gateway Duncit runs, one tool each: sessions, chats and full message history (groups and communities too), every message type and action, reactions, receipts, polls, groups, contacts and privacy ids, channels, status, labels, catalog, calls, media, webhooks and events, statistics and health. Answers carry evidence (verified, source, scope, completeness). Plus the capability registry, coverage, gaps, diagnostics, audit log and settings.',
  },
  {
    key: 'simulator',
    label: 'App Web Simulator',
    description:
      'Real browsers on real Duncit applications: open an application on an emulated device, sign in with a saved account by its id, run and check steps, run scenarios, record, edit and render videos, and prepare them for Support Learnings or Marketing.',
  },
  { key: 'tests', label: 'Testing & quality', description: 'The confidence dashboard, unit, E2E, stress and regression runs, E2E flows and the manual test board.' },
  { key: 'ads', label: 'Ads', description: 'Ad requests and campaigns.' },
  { key: 'chat', label: 'Chat', description: 'Pod chats and staff chat.' },
  { key: 'mcp', label: 'MCP', description: 'This MCP service: its tools, connections and usage.' },
  {
    key: 'lite',
    label: 'Duncit Lite',
    description: 'Duncit Lite events (lite.duncit.com): discover, create and manage events, guests, check-in, calendars and the Lite console — as your Lite account (same email).',
  },
] as const;

export type McpCategoryKey = (typeof MCP_CATEGORIES)[number]['key'];

/**
 * Categories whose tools come from another product's API rather than a module
 * of this one — they are filled at run time (see lite/lite.catalog.ts), so no
 * module is filed under them.
 */
export const REMOTE_CATEGORIES: ReadonlySet<McpCategoryKey> = new Set<McpCategoryKey>(['lite']);
export type ModuleName = keyof typeof typeDefsByModule;

export const MODULE_CATEGORY: Record<ModuleName, McpCategoryKey | null> = {
  rootTypeDefs: null,
  tableQueryTypeDefs: null,
  authTypeDefs: null,
  truecallerTypeDefs: null,
  captchaTypeDefs: null,
  otpTypeDefs: null,
  apiKeyTypeDefs: null,
  tableApiTypeDefs: null,
  envEntryTypeDefs: null,

  userTypeDefs: 'users',
  userAuditTypeDefs: 'users',
  userRoleTypeDefs: 'users',
  rbacTypeDefs: 'users',
  verificationTypeDefs: 'users',
  accountHealthTypeDefs: 'users',
  portalAccessTypeDefs: 'users',
  accountDeletionTypeDefs: 'users',
  // The Admin Panel's deletion schedule and its run log. "Run now" is a purge,
  // so it is DESTRUCTIVE and waits for mcp_confirm like every other delete.
  accountDeletionCronTypeDefs: 'users',
  approvalTypeDefs: 'users',

  profileTypeDefs: 'account',
  commPreferenceTypeDefs: 'account',
  privacyTypeDefs: 'account',
  blockTypeDefs: 'account',
  contactChangeTypeDefs: 'account',
  addressBookTypeDefs: 'account',
  contactsTypeDefs: 'account',
  notificationTypeDefs: 'account',

  settingsTypeDefs: 'platform',
  locationTypeDefs: 'platform',
  locationSubscriptionTypeDefs: 'platform',
  appPopupTypeDefs: 'platform',
  officialStatusTypeDefs: 'platform',
  entityAuditTypeDefs: 'platform',
  tableChangeLogTypeDefs: 'platform',
  // A search-box helper: it turns words into table filters and reads no data, so it is not an MCP tool.
  tableAiSearchTypeDefs: null,
  backgroundJobTypeDefs: 'platform',
  portalModeTypeDefs: 'platform',
  dashboardLayoutTypeDefs: 'platform',
  shellStateTypeDefs: 'platform',
  linkPreviewTypeDefs: 'platform',
  globalSearchTypeDefs: 'platform',
  websiteSearchTypeDefs: 'platform',
  // The upload operations every app and console sends stay Platform tools (their
  // names must not change); the Uploads console also lists them (self-service.ts).
  uploadTypeDefs: 'platform',
  uploadSettingTypeDefs: 'platform',
  emailValidationTypeDefs: 'platform',
  // The Uploads console: every file's record and history, links, imports, deletes.
  uploadedFileTypeDefs: 'uploads',

  localizationTypeDefs: 'localization',

  podTypeDefs: 'pods',
  podMemberTypeDefs: 'pods',
  podAuditTypeDefs: 'pods',
  podChangeRequestTypeDefs: 'pods',
  podHelpTypeDefs: 'pods',
  liveRolesTypeDefs: 'pods',
  podPlanTypeDefs: 'pods',
  podDraftTypeDefs: 'pods',
  podSeriesTypeDefs: 'pods',
  autoPodTypeDefs: 'pods',
  podPendingViewTypeDefs: 'pods',
  podIdeaTypeDefs: 'pods',
  podAttendanceTypeDefs: 'pods',
  eventTicketTypeDefs: 'pods',
  bouncerTypeDefs: 'pods',
  feedbackTypeDefs: 'pods',
  categoryTypeDefs: 'pods',
  searchTypeDefs: 'pods',
  interviewTypeDefs: 'pods',

  clubTypeDefs: 'clubs',
  regionTypeDefs: 'clubs',
  clubAdminTypeDefs: 'clubs',
  // Club WhatsApp automation; its sends ask for a yes (risk.ts CONFIRM_FIELDS).
  clubWhatsappTypeDefs: 'clubs',
  clubHostsTypeDefs: 'clubs',
  clubAdminProfileTypeDefs: 'clubs',
  clubSlotRequestTypeDefs: 'clubs',
  eventRequestTypeDefs: 'clubs',

  venueTypeDefs: 'venues',
  venueFoodTypeDefs: 'venues',
  // A venue's staff screen logins: which roles have one, by which e-mail, last used when
  // (venueKitchenLogins) is the owner's to read. Setting or removing one carries a password
  // and signs screens out (the word "login" keeps both out), and the screens' own calls are
  // denied by name in denylist.ts: a board is read by a screen, not an agent.
  venueKitchenTypeDefs: 'venues',
  // Venue Smart. The owner's reads and staff-safe writes (tables, tasks, cameras, footfall)
  // are tools; pairing, device sign-outs and role changes, and every call a paired device or
  // a guest's table QR makes, are denied by name in denylist.ts.
  venueDeviceTypeDefs: 'venues',
  venueTableTypeDefs: 'venues',
  venueCameraTypeDefs: 'venues',
  venueLiveTypeDefs: 'venues',
  venueReputationTypeDefs: 'venues',
  // Venue Smart POS: the reads (menu, staff, registers, shifts, bills, Orders board, sales) and the staff
  // list are tools; the counter's money, PINs and settings are denied by name in denylist.ts.
  venuePosTypeDefs: 'venues',
  venueSlotTypeDefs: 'venues',
  venuePricingTypeDefs: 'venues',
  venueOfferTypeDefs: 'venues',
  // A pod at the host's own venue: the host's choice and search, and the Pods console's review.
  hostVenueTypeDefs: 'pods',
  // Places hosts use that are not onboarded, read in the Venues console.
  externalVenueTypeDefs: 'venues',
  venueKitTypeDefs: 'venues',
  // Plans: prices, a venue's plan, its payments and its usage are tools; paying and recording
  // money are denied by name in denylist.ts.
  venuePlanTypeDefs: 'venues',
  venuePlanRequestTypeDefs: 'venues',
  studioFeatureTypeDefs: 'venues',
  podVenueOfferTypeDefs: 'venues',
  podPartnerRequestTypeDefs: 'venues',
  slotTemplateTypeDefs: 'venues',
  venueRentalTypeDefs: 'venues',
  venueChatTypeDefs: 'venues',

  hostTypeDefs: 'hosts',
  // A venue's and a host's banner kit — edited with the record it sits on.
  bannerKitTypeDefs: 'venues',
  hostRequestTypeDefs: 'hosts',

  financeTypeDefs: 'finance',
  taxDeductionTypeDefs: 'finance',
  paymentTypeDefs: 'finance',
  bookingTermsTypeDefs: 'finance',
  failedPaymentTypeDefs: 'finance',
  paymentTraceTypeDefs: 'finance',
  financeDatabaseTypeDefs: 'finance',
  couponTypeDefs: 'finance',
  expenseTypeDefs: 'finance',
  expenseOptionTypeDefs: 'finance',
  podExpenseTypeDefs: 'finance',
  podCalculatorTypeDefs: 'finance',
  walletTypeDefs: 'finance',
  // Withdrawal approvals, Send Money and the payout audit trail.
  payoutTypeDefs: 'finance',
  bankCheckTypeDefs: 'finance',
  financePayrollTypeDefs: 'finance',
  founderTypeDefs: 'finance',

  coinTypeDefs: 'loyalty',
  giftCardTypeDefs: 'loyalty',
  physicalGiftCardTypeDefs: 'loyalty',
  giftCardOrderTypeDefs: 'loyalty',

  employeeExpenseTypeDefs: 'employee',
  myEmployeeTargetTypeDefs: 'employee',
  myHrEmployeeTypeDefs: 'employee',
  myHrLeaveTypeDefs: 'employee',
  myPayrollTypeDefs: 'employee',
  myBankRequestTypeDefs: 'employee',
  myHrCalendarTypeDefs: 'employee',

  inventoryTypeDefs: 'partner-brand',
  productReviewTypeDefs: 'partner-brand',
  partnerDashboardTypeDefs: 'partner-brand',
  productOrderTypeDefs: 'partner-brand',
  productCartTypeDefs: 'partner-brand',
  podShopReturnTypeDefs: 'partner-brand',
  podShopPolicyTypeDefs: 'partner-brand',
  catalogDeletionTypeDefs: 'partner-brand',
  brandPickupLocationTypeDefs: 'partner-brand',
  ecommBrandTypeDefs: 'partner-brand',

  storeTypeDefs: 'ecomm-store',
  storeAdminTypeDefs: 'ecomm-store',
  storeLegalTypeDefs: 'ecomm-store',
  storeShippingTypeDefs: 'ecomm-store',
  storeSupportTypeDefs: 'ecomm-store',

  referralTypeDefs: 'engagement',
  // The admin side of referrals is run from the Loyalty console (Refer & Earn).
  referralAdminTypeDefs: 'loyalty',
  // A pod page's offer and its unlock are members' own pod actions; the
  // programme's settings and dashboard are run from the Loyalty console.
  smartIncentiveTypeDefs: 'pods',
  smartIncentiveAdminTypeDefs: 'loyalty',
  commissionOfferTypeDefs: 'pods',
  commissionOfferAdminTypeDefs: 'loyalty',
  // Loyalty's timed coupon offers, and the Coupons screen members read.
  timedOfferTypeDefs: 'loyalty',
  leaderboardTypeDefs: 'engagement',
  membershipTypeDefs: 'engagement',
  badgeTypeDefs: 'engagement',
  postTypeDefs: 'engagement',
  partnerEngagementTypeDefs: 'partner-engagement',

  challengeTypeDefs: 'challenges',
  challengeToolTypeDefs: 'challenges',
  podChallengeTypeDefs: 'challenges',
  podChallengeAdminTypeDefs: 'challenges',

  gigJobTypeDefs: 'gig-jobs',

  aiTypeDefs: 'ai',
  askBotTypeDefs: 'ai',
  agentTypeDefs: 'ai',
  askDuncitTypeDefs: 'ai',
  askDuncitAdminTypeDefs: 'ai',
  intelTypeDefs: 'ai',
  aiPromptTypeDefs: 'ai',
  aiPromptLibraryTypeDefs: 'ai',
  openAiUsageTypeDefs: 'ai',
  openAiModelTypeDefs: 'ai',
  chatModelTypeDefs: 'ai',
  // A live microphone recording from a portal chat: an agent never has one to send.
  chatVoiceTypeDefs: null,
  speechTypeDefs: 'ai',
  notetakerTypeDefs: 'ai',
  aiFeatureTypeDefs: 'ai',
  aiLimitsTypeDefs: 'ai',
  aiOverviewTypeDefs: 'ai',
  aiMonitoringTypeDefs: 'ai',
  automationTypeDefs: 'ai',
  // WhatsApp bots (Agents portal): numbers, sessions, logs, controls — lent to the agents connector.
  whatsappBotTypeDefs: 'ai',
  workflowTypeDefs: 'workflows',

  websiteContentTypeDefs: 'website',
  somethingForYouTypeDefs: 'website',
  websiteNavTypeDefs: 'website',
  websiteReelTypeDefs: 'website',
  // duncit.com/apps pages and the subtitles of their promo videos and Learnings (Website portal > Apps).
  appPageTypeDefs: 'website',
  websiteBannerTypeDefs: 'website',
  videoCaptionTypeDefs: 'website',
  websiteEarnTypeDefs: 'website',
  cmsTypeDefs: 'website',
  publicPageTypeDefs: 'website',
  websitePageTypeDefs: 'website',
  newsletterTypeDefs: 'website',
  contactTypeDefs: 'website',

  jobApplicationTypeDefs: 'hr',
  careersTypeDefs: 'website',
  teamStructureTypeDefs: 'hr',
  hrEmployeeTypeDefs: 'hr',
  hrSettingsTypeDefs: 'hr',
  hrLeaveTypeDefs: 'hr',
  hrPayrollTypeDefs: 'hr',
  hrBankRequestTypeDefs: 'hr',

  policyTypeDefs: 'legal',
  policyAcceptanceTypeDefs: 'legal',
  legalDocumentTypeDefs: 'legal',
  contractTypeDefs: 'legal',
  grievanceTypeDefs: 'legal',
  legalInfoTypeDefs: 'legal',
  // Decided in Legal > Account Health Appeals; filing one is a member action,
  // which the app connector reaches through this category too.
  healthAppealTypeDefs: 'legal',

  faqTypeDefs: 'support',
  tutorialTypeDefs: 'support',
  learningTypeDefs: 'support',
  tutorialCommentTypeDefs: 'support',
  learningAskTypeDefs: 'support',
  ticketTypeDefs: 'support',
  supportChatTypeDefs: 'support',

  moderationTypeDefs: 'moderation',
  reportTypeDefs: 'moderation',

  crmTypeDefs: 'crm',
  commsProviderTypeDefs: 'crm',
  communicationLogTypeDefs: 'crm',
  crmCallConsoleTypeDefs: 'communications',
  telephonyAppTypeDefs: 'tech',
  crmCallTypeDefs: 'crm',
  callPromptTypeDefs: 'crm',
  callWorkflowTypeDefs: 'crm',
  emailVerificationTypeDefs: 'crm',
  serviceOfferedTypeDefs: 'crm',
  managedOptionTypeDefs: 'crm',
  crmEmailTemplateTypeDefs: 'crm',
  reminderTypeDefs: 'crm',
  deviceCallTypeDefs: 'crm',
  leadAiTypeDefs: 'crm',
  waLeadsTypeDefs: 'crm',
  waLeadOpsTypeDefs: 'crm',
  // Running WhatsApp groups from a linked number; every change asks for a yes (risk.ts).
  waGroupsTypeDefs: 'crm',
  prospectLeadTypeDefs: 'crm',
  leadQualityTypeDefs: 'crm',
  crmAppSettingsTypeDefs: 'crm',
  leadResearchTypeDefs: 'crm',
  strategicTypeDefs: 'onboarding',
  strategicMapTypeDefs: 'onboarding',
  leadMediaTypeDefs: 'crm',
  leadMoveTypeDefs: 'crm',
  leadStageTypeDefs: 'crm',
  leadDashboardTypeDefs: 'crm',
  surveyTypeDefs: 'crm',

  meetingTypeDefs: 'onboarding',
  earnMeetingTypeDefs: 'onboarding',
  onboardingIntegrationTypeDefs: 'onboarding',
  onboardingIntroTypeDefs: 'onboarding',
  onboardingQuestionTypeDefs: 'onboarding',
  leadSurveyTypeDefs: 'onboarding',
  externalSurveyTypeDefs: 'onboarding',

  emailFragmentTypeDefs: 'communications',
  emailLogTypeDefs: 'communications',
  mailPreferenceTypeDefs: 'communications',
  marketingConsentTypeDefs: 'communications',
  emailTemplateTypeDefs: 'communications',
  mailAutomationTypeDefs: 'communications',
  emailWarmupTypeDefs: 'communications',
  aisensyTypeDefs: 'communications',
  // Every AiSensy API call and webhook post, redacted, kept 180 days.
  aisensyLogTypeDefs: 'communications',
  waAutomationTypeDefs: 'communications',
  // WhatsApp delivery tracking: unified log, message detail, dashboard, webhook health, retries.
  whatsappDeliveryTypeDefs: 'communications',
  waActivityTypeDefs: 'communications',
  whatsappTypeDefs: 'communications',
  waCampaignTypeDefs: 'communications',
  msg91TypeDefs: 'communications',
  slackTypeDefs: 'communications',
  slackAlertTypeDefs: 'communications',

  marketingTypeDefs: 'marketing',
  crmAudienceTypeDefs: 'marketing',
  // What the contact mapping found for the people of an audience, and looking again.
  contactMapTypeDefs: 'marketing',
  campaignTypeDefs: 'marketing',
  campaignAppTypeDefs: 'marketing',
  // Campaigns of posts on one network, and what the networks, the links and the accounts say of them.
  campaignSocialTypeDefs: 'marketing',
  campaignWhatsappTypeDefs: 'marketing',
  shortLinkTypeDefs: 'marketing',
  socialTypeDefs: 'marketing',
  socialPublishTypeDefs: 'marketing',
  // Social Accounts › Profile Links: Duncit's own profile on each network, shown on every website and app.
  socialProfileLinksTypeDefs: 'marketing',
  // Social Calendar: what the networks say of a post once it is out.
  socialPostInsightsTypeDefs: 'marketing',
  // Social › Boosted Posts: an Instagram post run as a Meta ad; starting one spends money (risk.ts).
  socialBoostTypeDefs: 'marketing',
  metaAdsTypeDefs: 'marketing',
  // Social › Inbox: triage, assign and answer comments where the network allows.
  socialInboxTypeDefs: 'marketing',
  // Direct Messages: the chats themselves, their scores, reviews, exports and tracked links.
  socialChatTypeDefs: 'marketing',
  // How the AI is asked to write into a chat, and the bell of what happened.
  socialReplyTypeDefs: 'marketing',
  // Direct Messages › Followers: who follows each account, the messages to them and the logs of both.
  socialFollowerTypeDefs: 'marketing',
  marketingAlertTypeDefs: 'marketing',
  igLeadTypeDefs: 'marketing',
  competitorTypeDefs: 'marketing',
  socialIntelTypeDefs: 'marketing',
  // The one lead pipeline every source feeds, and its hand-over to the CRM.
  marketingLeadTypeDefs: 'marketing',
  // Outreach › Sequences: multi-step outreach to leads, stopped by a reply or an opt-out.
  outreachTypeDefs: 'marketing',
  occasionTypeDefs: 'marketing',
  websiteExperienceTypeDefs: 'marketing',
  websiteCampaignTypeDefs: 'marketing',
  websiteOccasionTypeDefs: 'marketing',
  podPromoTypeDefs: 'marketing',
  // Create › Media Library and Banners: images for banners, and pod banners from a style or a written layout.
  mediaAssetTypeDefs: 'marketing',
  podBannerTypeDefs: 'marketing',
  marketingRunTypeDefs: 'marketing',
  marketingAnalyticsTypeDefs: 'marketing',
  // Automation › Agents: the code-defined agents, their schedules and Run now.
  marketingAgentTypeDefs: 'marketing',
  // Reel Studio: reels cut from Drive footage, posted from the Marketing console.
  reelTypeDefs: 'marketing',
  // The Google Drive manager: everything Reel Studio's Drive identity (the connected Google account, else the service account) can open.
  googleDriveTypeDefs: 'marketing',
  // Video Generation: clips rendered on the person's own GPU, then edited in Reel Studio.
  videoGenTypeDefs: 'marketing',

  analyticsTypeDefs: 'analytics',
  clickstreamConfigTypeDefs: 'clickstream',
  clickstreamAnalyticsTypeDefs: 'clickstream',
  clickstreamHeatmapTypeDefs: 'clickstream',
  clickstreamSessionTypeDefs: 'clickstream',
  clickstreamDataTypeDefs: 'clickstream',
  entityAnalyticsTypeDefs: 'analytics',
  productAnalyticsTypeDefs: 'analytics',
  analyticsMailTypeDefs: 'analytics',
  analyticsAlertTypeDefs: 'analytics',
  appInsightsTypeDefs: 'analytics',
  appDownloadsTypeDefs: 'analytics',
  liveUsersTypeDefs: 'analytics',
  googleAnalyticsTypeDefs: 'analytics',

  telemetryTypeDefs: 'logs',
  signozTypeDefs: 'logs',
  statusReportTypeDefs: 'logs',
  graphqlMonitorTypeDefs: 'logs',

  techTypeDefs: 'tech',
  // Tech > Runtime Health: errors, crashes, failing pages and API calls, deploys (read-only).
  runtimeHealthTypeDefs: 'tech',
  // Scheduled jobs: every timer job's last runs (read-only).
  scheduledJobTypeDefs: 'tech',
  searchEngineTypeDefs: 'tech',
  whisperTypeDefs: 'tech',
  simulatorTypeDefs: 'simulator',
  simulatorStudioTypeDefs: 'simulator',
  simulatorAccountTypeDefs: 'simulator',
  // The account vault's writes take a password: a person makes them in the Tech console.
  simulatorVaultTypeDefs: null,
  // Tech › OpenWA. openwaRead/openwaWrite are served by the per-capability openwa_* tools (denylist.ts).
  openwaTypeDefs: 'openwa',
  packageUpdatesTypeDefs: 'tech',
  dataCloneTypeDefs: 'tech',
  dbBackupTypeDefs: 'tech',
  postgresAdminTypeDefs: 'tech',
  dnsTypeDefs: 'tech',
  sslTypeDefs: 'tech',
  // Tech > Security > Login verifications. Only the masked log tables reach an
  // AI client; the opened record, the decision and the sign-in screen's own
  // operations are person-only (see denylist.ts).
  portalSecurityTypeDefs: 'tech',
  portMapTypeDefs: 'tech',
  cloudflareTypeDefs: 'tech',
  appReleaseTypeDefs: 'tech',
  appBuildTypeDefs: 'tech',
  storeListingTypeDefs: 'tech',
  storeReleaseTypeDefs: 'tech',
  mobileAppTypeDefs: 'tech',
  mobileInstallTypeDefs: 'tech',
  e2eRunTypeDefs: 'tests',
  e2eFlowTypeDefs: 'tests',
  stressTestTypeDefs: 'tests',
  testsOverviewTypeDefs: 'tests',
  manualTestTypeDefs: 'tests',
  unitTestRunTypeDefs: 'tests',
  regressionReportTypeDefs: 'tests',
  rateLimitTypeDefs: 'tech',

  adsTypeDefs: 'ads',

  growthCalculationTypeDefs: 'targets',
  employeeTargetTypeDefs: 'targets',
  targetsDashboardTypeDefs: 'targets',

  chatTypeDefs: 'chat',
  staffChatTypeDefs: 'chat',

  mcpTypeDefs: 'mcp',
};

const LABELS: ReadonlyMap<string, string> = new Map(MCP_CATEGORIES.map((c) => [c.key, c.label]));

export const categoryLabel = (key: string): string => LABELS.get(key) ?? key;
