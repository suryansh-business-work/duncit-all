/**
 * `@duncit/forms/schemas` — the RHF + Zod contracts mWeb, the native app and
 * the partner console share.
 *
 * MUI-free on purpose: the package root renders `RhfTextField` and cannot reach
 * the native app, but the RULES can and must — mWeb and native had written each
 * of these twice and were already refusing different input with different
 * sentences (rules 27 and 40).
 *
 * Every export is a `make*Schema(t)` factory rather than a schema constant,
 * because the messages are localized copy and a Zod schema is built outside
 * React. A surface binds them once against its own bundled-English fallback:
 *
 * ```ts
 * import { makeLoginSchema } from '@duncit/forms/schemas';
 * import { fallbackT } from '../../i18n/fallback';
 * export const loginSchema = makeLoginSchema(fallbackT);
 * ```
 *
 * The `*Defaults` objects carry no copy, so they are plain constants.
 */
export type { Translate } from './translate';

export {
  makePasswordPairSchema,
  makePasswordWithOtpSchema,
  passwordPairDefaults,
  passwordWithOtpDefaults,
  type PasswordPairValues,
  type PasswordWithOtpValues,
} from './password-with-otp';

export {
  forgotPasswordDefaults,
  loginDefaults,
  LOGIN_CHANNELS,
  makeForgotPasswordSchema,
  makeLoginSchema,
  makeResetPasswordSchema,
  resetPasswordDefaults,
  type ForgotPasswordValues,
  type LoginChannel,
  type LoginFormValues,
  type ResetPasswordValues,
} from './auth';

export {
  DEFAULT_DIAL_CODE,
  identifierDefaults,
  loginPasswordDefaults,
  makeIdentifierSchema,
  makeLoginPasswordSchema,
  makeQuickSignupSchema,
  makeSocialSignupSchema,
  quickSignupDefaults,
  readContactIdentifier,
  socialSignupDefaults,
  splitName,
  type ContactIdentifier,
  type ContactKind,
  type IdentifierValues,
  type LoginPasswordValues,
  type QuickSignupValues,
  type SocialSignupValues,
} from './quick-auth';

export {
  currentPasswordDefaults,
  makeCurrentPasswordSchema,
  makeNewPasswordSchema,
  newPasswordDefaults,
  type CurrentPasswordValues,
  type NewPasswordValues,
} from './change-password';

export {
  deleteAccountDefaults,
  makeDeleteAccountSchema,
  type DeleteAccountValues,
} from './delete-account';

export {
  makeTwoFactorCodeSchema,
  twoFactorCodeDefaults,
  type TwoFactorCodeValues,
} from './two-factor';

export {
  makeSecurityExceptionSchema,
  securityExceptionDefaults,
  SECURITY_EXCEPTION_REASON_MAX,
  SECURITY_EXCEPTION_REASON_MIN,
  type SecurityExceptionValues,
} from './security-exception';

export {
  buildProfileDetailsInput,
  cleanProfileLinks,
  makeProfileBioSchema,
  makeProfileDetailsSchema,
  makeProfileLinksSchema,
  makeProfileNameSchemas,
  PROFILE_BIO_MAX_LENGTH,
  PROFILE_LINK_LABEL_MAX_LENGTH,
  PROFILE_LINKS_MAX,
  PROFILE_NAME_MAX_LENGTH,
  profileDetailsDefaults,
  type ProfileDetailsValues,
} from './profile';
// CRM Mobile App › Settings: the Slack channel each build is published to (CRM portal + Duncit CRM app).
export {
  makeCrmAppChannelsSchema,
  toCrmAppChannelsForm,
  type CrmAppChannelsValues,
} from './crm-app-channels';

export {
  blankWithdrawValues,
  buildWithdrawInput,
  defaultPayoutAccountId,
  makeWithdrawSchema,
  WITHDRAW_METHODS,
  type PayoutAccountChoice,
  type WithdrawInput,
  type WithdrawMethod,
  type WithdrawValues,
} from './withdraw';

export {
  DEFAULT_PAYOUT_CYCLE,
  makeUserPayoutCycleSchema,
  PAYOUT_CYCLE_LABEL_KEYS,
  PAYOUT_CYCLE_REASON_MAX,
  PAYOUT_CYCLES,
  payoutCycleArg,
  type PayoutCycle,
  type UserPayoutCycleValues,
} from './payout-cycle';

export {
  blankAddress,
  makeAddressSchema,
  type AddressValues,
} from './address';

export {
  makeShipToSchema,
  shipToValues,
  type ShipToSource,
  type ShipToValues,
} from './ship-to';

export {
  makeContactOtpSchema,
  makeContactValueSchema,
  type ContactOtpValues,
  type ContactValueValues,
} from './contact-change';

export {
  googleSignupDefaults,
  makeGoogleSignupSchema,
  makeSignupSchema,
  makeWhatsappNumberSchema,
  signupDefaults,
  whatsappNumberDefaults,
  WHATSAPP_NUMBER_NAMES,
  type GoogleSignupValues,
  type SignupFormValues,
  type WhatsappNumberValues,
} from './signup';

export {
  emptyTier,
  makeCancellationPolicySchema,
  toPolicyInput,
  toPolicyValues,
  type CancellationPolicyValues,
  type CancellationTierValues,
  type VenueCancellationChargeType,
  type VenueCancellationPolicy,
  type VenueCancellationTier,
} from './venue-cancellation';

export {
  makeVenueCancelPodSchema,
  venueCancelPodDefaults,
  type VenueCancelPodValues,
} from './venue-cancel-pod';

export { healthAppealDefaults, makeHealthAppealSchema, type HealthAppealValues } from './health-appeal';

export {
  POD_REQUEST_NOTE_MAX,
  POD_REQUEST_OVERRIDE_MAX,
  makePodRequestNoteSchema,
  makePodRequestOverrideSchema,
  type PodRequestNoteValues,
} from './pod-request';

export {
  forceMarkInitialValues,
  makeForceMarkSchema,
  type ForceCompanionValues,
  type ForceMarkValues,
} from './pod-attendance-force';
export { makePodShopReturnSchema, type PodShopReturnFormValues } from './pod-shop-return';
export { foodCheckoutDefaults, makeFoodCheckoutSchema, type FoodCheckoutValues } from './food-checkout';
export { makeVenueFeedbackSchema, type VenueFeedbackSchemaValues } from './venue-feedback';
export { makeYoutubeLinkSchema, youtubeLinkDefaults, type YoutubeLinkValues } from './video-link';
export { foodFeedbackDefaults, makeFoodFeedbackSchema, type FoodFeedbackValues } from './food-feedback';
export { makeNearbyFilterSchema, nearbyFilterDefaults, type NearbyFilterValues } from './nearby-filter';
export {
  FOOD_CANCEL_REASON_MAX,
  FOOD_CANCEL_REASON_MIN,
  foodOrderCancelDefaults,
  makeFoodOrderCancelSchema,
  type FoodOrderCancelValues,
} from './food-order-cancel';
export {
  FOOD_COUPON_DESCRIPTION_MAX,
  foodCouponToValues,
  makeFoodCouponSchema,
  toFoodCouponInput,
  type FoodCouponFormValues,
  type FoodCouponInput,
} from './food-coupon';
// A venue's GST declaration: one set of values and rules for every venue form.
export {
  blankVenueTaxValues,
  makeVenueTaxRefinement,
  toVenueTaxInput,
  toVenueTaxValues,
  VENUE_TAX_CATEGORIES,
  VENUE_TAX_SCHEMES,
  venueTaxNotes,
  venueTaxShape,
  type VenueTaxCategory,
  type VenueTaxNote,
  type VenueTaxProfileRecord,
  type VenueTaxRates,
  type VenueTaxScheme,
  type VenueTaxValues,
} from './venue-tax';
export {
  makeFoodGstinRule,
  makeFoodTaxDefaultsSchema,
  makeVenueFoodTaxRefinement,
  venueFoodTaxShape,
  type FoodTaxDefaultsOutput,
  type FoodTaxDefaultsValues,
  type VenueFoodTaxValues,
} from './food-tax';
export {
  GST_REGISTRATION_PCT_MAX,
  makeGstRegistrationSchema,
  type GstRegistrationOutput,
  type GstRegistrationValues,
} from './gst-registration';
// Warnings for a tax value that is accepted but risky under its rule.
export {
  INVOICE_NUMBER_MAX,
  INVOICE_PREFIX_MAX,
  SPECIFIED_PREMISES_TARIFF,
  foodGstAdvice,
  invoiceGstinAdvice,
  invoicePrefixAdvice,
  specifiedPremisesAdvice,
  ticketGstAdvice,
} from './tax-advice';
// Finance › GST & tax › TDS & TCS: what is held back from partner payouts.
export {
  TAX_CONFIRMATION_MAX,
  TAX_CONFIRMATION_MIN,
  TAX_HOST_BASE_OPTIONS,
  TAX_PAYOUT_KIND_OPTIONS,
  TCS_RATE_MAX,
  TDS_NO_PAN_RATE_MAX,
  TDS_RATE_MAX,
  TDS_THRESHOLD_MAX,
  makeTaxDeductionSchema,
  tcsAdvice,
  tdsAdvice,
  type TaxDeductionOutput,
  type TaxDeductionValues,
} from './tax-deductions';
// Finance › GST & tax: Duncit's tax identity and the GST rate per kind of payment.
export {
  GST_SETUP_MAX_ROWS,
  GST_SETUP_RATE_MAX,
  GST_SETUP_RESTAURANT_MAX,
  makeGstBusinessSchema,
  makeShopOrderingSchema,
  type ShopOrderingValues,
  makeGstCategoriesSchema,
  makeGstRatesSchema,
  makeSpecifiedPremisesSchema,
  type SpecifiedPremisesOutput,
  type SpecifiedPremisesValues,
  type GstBusinessOutput,
  type GstBusinessValues,
  type GstCategoriesOutput,
  type GstCategoriesValues,
  type GstRatesOutput,
  type GstRatesValues,
} from './gst-setup';
export { makeRentalItemsSchema, type RentalItemsOutput } from './rental-items';
export { makeMarkRentalSchema, type MarkRentalOutput, type MarkRentalValues } from './mark-rental';
export { makeRentalProofSchema, type RentalProofFormValues, type RentalProofOutput } from './rental-proof';
export { BANK_PAYOUT_METHODS, type BankPayoutMethod } from '../patterns';
export { makeQuickAccessSchema, type QuickAccessValues } from './quick-access';
export { makeTutorialCommentSchema, type TutorialCommentValues } from './tutorial-comment';
export {
  FOOD_DISH_CATEGORY_MAX,
  FOOD_DISH_DESCRIPTION_MAX,
  FOOD_DISH_NAME_MAX,
  FOOD_LIQUOR_LICENCE_MAX,
  foodDishShape,
  foodLicencesShape,
  foodMenuLimitsOf,
  foodOrderingShape,
  makeFoodMenuSchema,
  makeVenueFoodRefinement,
  NO_FOOD_MENU_LIMITS,
  venueFoodShape,
  type FoodMenuLimits,
  type FoodMenuSchemaValues,
  type VenueFoodRuleOptions,
} from './food-menu';
export {
  blankPodCompleteValues,
  buildPodCompleteInput,
  makePodCompleteSchema,
  VENUE_USAGE_LIMITS,
  addVenueBillIssues,
  addVenueUsageIssues,
  venueExtraAmountOf,
  venueUsageInput,
  type PodCompleteInput,
  type PodCompleteValues,
  type VenueBillRuleLabels,
} from './pod-complete';
export {
  blankWalletStatementValues,
  buildWalletStatementVariables,
  makeWalletStatementSchema,
  WALLET_STATEMENT_IDLE,
  walletStatementDone,
  type WalletStatementFile,
  type WalletStatementOutcome,
  type WalletStatementValues,
  type WalletStatementVariables,
} from './wallet-statement';
export {
  EVENT_REQUEST_NOTE_MAX,
  eventRequestDefaults,
  makeEventRequestSchema,
  type EventRequestValues,
} from './event-request';
// Venue and dish videos: an uploaded clip or a YouTube link (reads @duncit/regex YOUTUBE_URL).
export {
  VENUE_VIDEO_FOLDER,
  venueVideoOf,
  venueVideosOf,
  youtubeVideoId,
  type FileVideo,
  type VenueVideo,
  type YoutubeVideo,
} from './venue-videos';
export {
  GIG_LIMITS,
  gigInterestDefaults,
  makeFreelancerProfileSchema,
  makeGigInterestSchema,
  makeGigJobSchema,
  type FreelancerProfileSchemaValues,
  type GigJobSchemaValues,
} from './gig-job';

export { pricingInclusionSchema, type PricingInclusionSchemaValues } from './pricing-inclusion';

export {
  BOOKING_OFFER_LIMITS,
  MIN_BUSINESS_MODELS,
  makeBookingOffersSchema,
  nextMinBusinessRow,
  toBookingOffersInput,
  toBookingOffersValues,
  type BookingOffersValues,
  type MinBusinessRowValues,
  type VenueOfferSettings,
} from './venue-offer-settings';

export {
  POD_TICKET_PRICE_MAX,
  makePodTermsShape,
  minPaidGuestsOk,
  podTermsDefaults,
  podTermsInputOf,
  podTermsValid,
  ticketPriceOk,
  type PodTermsSource,
  type PodTermsValues,
} from './venue-pod-terms';

export { VENUE_CHAT_TEXT_MAX, makeVenueChatEditSchema, type VenueChatEditValues } from './venue-chat-line';

export {
  counterAsksMinGuests,
  makeVenueOfferAskSchema,
  makeVenueOfferCounterSchema,
  makeVenueOfferRejectSchema,
  offerNoteField,
  offeringsTextField,
  venueOfferAskDefaults,
  venueOfferCounterDefaults,
  venueOfferEditDefaults,
  venueOfferRejectDefaults,
  venueOfferCounterTermsOf,
  venueOfferTermsOf,
  VENUE_OFFER_COUNTER_MODELS,
  VENUE_OFFER_GUESTS_MAX,
  VENUE_OFFER_IMAGES_MAX,
  VENUE_OFFER_NOTE_MAX,
  VENUE_OFFER_RATE_MAX,
  type VenueOfferAskValues,
  type VenueOfferCounterSource,
  type VenueOfferCounterValues,
  type VenueOfferRejectValues,
  type VenueOfferTerms,
} from './venue-offer-counter';

export {
  addFreeJustificationIssues,
  freeJustificationDefaults,
  freeJustificationFields,
  type FreeJustificationValues,
} from './free-arrangement';

export {
  buildPhysicalGiftCardInput,
  formatPhysicalGiftCardNumber,
  formatPhysicalGiftCardPasscode,
  makePhysicalGiftCardSchema,
  physicalGiftCardDefaults,
  physicalGiftCardErrorKey,
  type PhysicalGiftCardErrorKey,
  type PhysicalGiftCardRefusal,
  type PhysicalGiftCardValues,
} from './physical-gift-card';

export {
  GIFT_CARD_TEXT_LIMITS,
  canOrderPhysical,
  giftCardPurchaseDefaults,
  giftCardPurchaseRecipient,
  giftCardPurchaseTotals,
  makeGiftCardPurchaseSchema,
  maxQuantityFor,
  type GiftCardDeliveryMode,
  type GiftCardPurchasePolicy,
  type GiftCardPurchaseTotals,
  type GiftCardPurchaseValues,
} from './gift-card-purchase';

export {
  BANNER_KIT_LIMITS,
  bannerKitPhotoEntries,
  isBrandColorEntry,
  isInstagramHandleEntry,
  makeBannerKitSchema,
  normalizeInstagramHandle,
  type BannerKitValues,
} from './banner-kit';

export {
  makePaymentClaimSchema,
  PAYMENT_EVIDENCE_FOLDER,
  PAYMENT_EVIDENCE_HINT_KEYS,
  PAYMENT_EVIDENCE_LABEL_KEYS,
  PAYMENT_EVIDENCE_MAX_FILES,
  PAYMENT_EVIDENCE_MIME_TYPES,
  PAYMENT_EVIDENCE_TYPES,
  paymentClaimDefaults,
  paymentClaimInput,
  paymentEvidenceAccepts,
  type PaymentClaimInput,
  type PaymentClaimValues,
  type PaymentEvidenceFileType,
  type PaymentEvidenceType,
} from './payment-claim';
export {
  aiLimitRequestDefaults,
  makeAiLimitRequestSchema,
  toAiLimitRequestInput,
  type AiLimitRequestValues,
} from './ai-limit-request';
export {
  askDuncitHandoverDefaults,
  makeAskDuncitHandoverSchema,
  type AskDuncitHandoverValues,
} from './ask-duncit-handover';
// The CRM lead forms (CRM portal + Duncit CRM Android app).
export {
  contactSchema,
  contactsSchemaFor,
  DUPLICATE_CHECK_DEBOUNCE_MS,
  duplicateCheckKey,
  emptyCrmContact,
  isWebUrl,
  makeCommunityLeadSchema,
  makeCreatorLeadSchema,
  makeEcommLeadSchema,
  makeHostLeadSchema,
  makeVenueLeadSchema,
  numeric,
  phone,
  serviceOfferedSchema,
  SOCIAL_LINK_MAX,
  SOCIAL_NAME_MAX,
  socialLinksSchema,
  urlish,
  withSocialLinks,
  type CrmContactValues,
  type DuplicateCheckValues,
} from './crm-leads';
// Console sign-in (every portal's login card + the Duncit CRM app).
export {
  consoleLoginDefaults,
  makeConsoleLoginSchema,
  type ConsoleLoginValues,
} from './console-login';
// A venue staff screen's login, set by the owner (Partners console, mWeb, native).
export {
  KITCHEN_LOGIN_EMAIL_MAX,
  kitchenLoginDefaults,
  makeKitchenLoginSchema,
  type KitchenLoginValues,
} from './kitchen-login';
// A WhatsApp user lead added or edited by hand (CRM portal + Duncit CRM app).
export {
  makeUserLeadSchema,
  USER_LEAD_NAME_MAX,
  userLeadDefaults,
  type UserLeadValues,
} from './user-lead';
// One address to check now (CRM portal + Duncit CRM app Email Verifier).
export { emailVerifyDefaults, makeEmailVerifySchema, type EmailVerifyValues } from './email-verify';
// CRM Lead Research › Discover leads (CRM portal + Duncit CRM app).
export {
  DISCOVERY_LEAD_TYPES,
  DISCOVERY_LIMITS,
  DISCOVERY_SOURCES,
  leadDiscoveryDefaults,
  makeLeadDiscoverySchema,
  toLeadDiscoveryInput,
  type LeadDiscoveryInput,
  type LeadDiscoveryValues,
} from './lead-discovery';
// CRM › Tools › Move leads: file leads under another lead type (CRM portal + Duncit CRM app).
export {
  makeMoveLeadsSchema,
  MOVE_LEAD_TYPES,
  MOVE_LEADS_LIMITS,
  moveLeadsDefaults,
  toMoveLeadsInput,
  type MoveLeadsInput,
  type MoveLeadsSubmit,
  type MoveLeadsValues,
  type MoveLeadType,
} from './move-leads';
// CRM › Data › Venues: Amenities and Event Suitability entries (CRM portal + Duncit CRM app).
export {
  makeManagedOptionSchema,
  managedOptionDefaults,
  toManagedOptionInput,
  type ManagedOptionValues,
} from './managed-option';
// CRM › AI Call Prompts › Static Content (CRM portal + Duncit CRM app).
export {
  CALL_PROMPT_LANGUAGES,
  CALL_PROMPT_LIMITS,
  aiCallDefaults,
  callPromptDefaults,
  makeAiCallSchema,
  makeCallPromptSchema,
  type AiCallValues,
  type CallPromptValues,
} from './call-prompt';
// CRM › AI Call Prompts › Dynamic Content: call workflows (CRM portal + Duncit CRM app; server twin callWorkflow.graph.ts).
export {
  CALL_WORKFLOW_ACTIONS,
  CALL_WORKFLOW_ACTION_KEYS,
  CALL_WORKFLOW_DATA_SOURCES,
  CALL_WORKFLOW_DATA_SOURCE_KEYS,
  CALL_WORKFLOW_DEFAULT_CALLBACK_HOURS,
  CALL_WORKFLOW_LIMITS,
  CALL_WORKFLOW_NODE_HINT_KEYS,
  CALL_WORKFLOW_NODE_TYPES,
  CALL_WORKFLOW_NODE_TYPE_KEYS,
  CALL_WORKFLOW_REQUIRED,
  callWorkflowDetailsDefaults,
  callWorkflowHasText,
  callWorkflowNodeData,
  callWorkflowNodeValues,
  isCallWorkflowNodeType,
  makeCallWorkflowDetailsSchema,
  makeCallWorkflowEdgeSchema,
  makeCallWorkflowNodeSchema,
  newCallWorkflowGraph,
  nextCallWorkflowId,
  toSaveCallWorkflowInput,
  type CallWorkflowAction,
  type CallWorkflowDataSource,
  type CallWorkflowDetailsValues,
  type CallWorkflowEdgeDraft,
  type CallWorkflowEdgeValues,
  type CallWorkflowGraphDraft,
  type CallWorkflowIssue,
  type CallWorkflowNodeData,
  type CallWorkflowNodeDraft,
  type CallWorkflowNodeType,
  type CallWorkflowNodeValues,
  type SaveCallWorkflowInput,
} from './call-workflow';
export {
  callWorkflowGraphIssues,
  callWorkflowIssuesFrom,
  callWorkflowIssueTarget,
  callWorkflowReachable,
  type CallWorkflowIssueTarget,
} from './call-workflow-graph';
// CRM › Leads › Nearby leads search (CRM portal + Duncit CRM app).
export {
  NEARBY_RADIUS,
  makeNearbyLeadsSchema,
  nearbyLeadsDefaults,
  type NearbyLeadsValues,
} from './nearby-leads';
// Strategic Nearby Mapping (Onboarding portal, CRM portal + Duncit CRM app).
export {
  STRATEGIC_SHORTLIST_LIMITS,
  NEARBY_EVERY_DAYS,
  NEARBY_TARGET,
  makeNearbyMapSchema,
  makeNearbySettingsSchema,
  makeStrategicShortlistSchema,
  nearbyMapDefaults,
  strategicShortlistDefaults,
  type NearbyMapValues,
  type NearbySettingsValues,
  type StrategicShortlistValues,
} from './strategic-nearby';
// CRM lead Quality tab: record evidence for a criterion (CRM portal + Duncit CRM app).
export {
  LEAD_EVIDENCE_MIN,
  LEAD_EVIDENCE_STATUSES,
  LEAD_EVIDENCE_TEXT_MAX,
  LEAD_EVIDENCE_URL_MAX,
  leadEvidenceDecision,
  leadEvidenceDefaults,
  makeLeadEvidenceSchema,
  type LeadEvidenceDecision,
  type LeadEvidenceStatus,
  type LeadEvidenceValues,
  type RecordedLeadEvidence,
} from './lead-evidence';
// CRM › Settings › Lead Quality Score editor, bound to a client's generated rules copy.
export {
  leadQualityEditor,
  leadQualityNumber,
  type LeadQualityBandValues,
  type LeadQualityBody,
  type LeadQualityConfigInput,
  type LeadQualityCriterionValues,
  type LeadQualityEditor,
  type LeadQualityFormValues,
  type LeadQualityMode,
  type LeadQualityRules,
  type LeadQualityStoredConfig,
  type LeadQualitySubCriterionValues,
} from './lead-quality-config';
export {
  isLeadQualityLeaf,
  leadQualityFailure,
  leadQualityFieldName,
  leadQualityFormPath,
  leadQualityHasIssueWithin,
  leadQualityIssueMessage,
  leadQualityIssuesAt,
  type LeadQualityFailure,
  type LeadQualityIssueLike,
} from './lead-quality-issues';
export { LOW_QUALITY_SCORE, isLowQualityLead } from './lead-quality-row';
// CRM › Settings › Dynamic Fields (CRM portal + Duncit CRM app).
export {
  DYNAMIC_FIELD_APPLIES,
  DYNAMIC_FIELD_KIND_KEY,
  DYNAMIC_FIELD_KINDS,
  deriveDynamicFieldName,
  dynamicFieldDefaults,
  dynamicFieldValuesFromRow,
  makeDynamicFieldSchema,
  moveDynamicFieldRow,
  toDynamicFieldInput,
  type DynamicFieldInput,
  type DynamicFieldKind,
  type DynamicFieldOption,
  type DynamicFieldRow,
  type DynamicFieldValues,
} from './dynamic-field';
// CRM › Tools › WhatsApp Lead Generator: linking an account with its phone number (CRM portal + Duncit CRM app).
export { makeWaPairingSchema, type WaPairingValues } from './wa-pairing';
// Agents › AiSensy › Numbers: add or edit an AiSensy number (keys are write-only).
export {
  AISENSY_NUMBER_LIMITS,
  aisensyNumberDefaults,
  aisensyNumberValuesOf,
  makeAisensyNumberSchema,
  toSaveAisensyNumberInput,
  type AisensyNumberValues,
} from './aisensy-number';
// Club Admin › Hosts › one host: the engagement status and note (Partners console, mWeb + native app).
export {
  engagementOptions,
  HOST_ENGAGEMENT_NOTE_MAX,
  hostEngagementValuesOf,
  makeHostEngagementSchema,
  toSetClubHostEngagementVariables,
  type HostEngagementStatusOption,
  type HostEngagementValues,
} from './host-engagement';
// Tech › OpenWA: the gateway's settings and the chat a history read names (the server's own limits).
export {
  makeOpenWaChatIdRule,
  makeOpenWaSettingsSchema,
  OPENWA_HISTORY_LIMITS,
  OPENWA_SETTINGS_LIMITS,
  openWaLinesOf,
  toOpenWaSettingsInput,
  toOpenWaSettingsValues,
  type OpenWaSettingsSource,
  type OpenWaSettingsValues,
} from './openwa';
// A club's WhatsApp automation: its settings and the update to followers (MUI club panel + the native Club WhatsApp screen).
export {
  CLUB_WA_BATCH_WINDOWS,
  CLUB_WA_BLANK_DESTINATION,
  CLUB_WA_FOLLOWER_EVERY_BOUNDS,
  CLUB_WA_FOLLOWER_MODES,
  CLUB_WA_INTERVAL_BOUNDS,
  CLUB_WA_MAX_GROUPS,
  CLUB_WA_TEMPLATE_MAX,
  CLUB_WA_TRIGGERS,
  CLUB_WA_UPDATE_MAX,
  CLUB_WA_UPDATE_MIN,
  CLUB_WA_WELCOME_MAX,
  clubWaFollowerMessageDefaults,
  clubWaFollowerMessages,
  clubWaGroupKey,
  clubWaSettingsMessages,
  makeClubWaFollowerMessageSchema,
  makeClubWaSettingsSchema,
  toClubWaFollowerMessageInput,
  toClubWaSettingsForm,
  toClubWaSettingsInput,
  type ClubWaDestination,
  type ClubWaDestinationValues,
  type ClubWaFollowerMessages,
  type ClubWaFollowerMessageValues,
  type ClubWaFollowerMode,
  type ClubWaSettingsFormInput,
  type ClubWaSettingsInput,
  type ClubWaSettingsMessages,
  type ClubWaSettingsSource,
  type ClubWaSettingsValues,
  type ClubWaTrigger,
  CLUB_WA_SETTINGS_VIEWS,
  CLUB_WA_VIEW_TITLE_KEY,
  CLUB_WA_VIEWS,
  clubWaGroupsCaption,
  clubWaLogCaption,
  clubWaStatusCaption,
  clubWaTriggersCaption,
  clubWaViewOf,
  clubWaViewOfErrors,
  isClubWaFormView,
  type ClubWaSettingsView,
  type ClubWaView,
} from './club-whatsapp';
// WhatsApp leads: messages, bulk sends, sending limits, lists, lead edits (CRM portal + Duncit CRM app).
export {
  makeWaAddLeadsSchema,
  makeWaAiFilterSchema,
  makeWaAiMessageSchema,
  makeWaBroadcastSchema,
  makeWaBulkEditSchema,
  makeWaLeadEditSchema,
  makeWaLeadListSchema,
  makeWaMessageSchema,
  makeWaResolveLogSchema,
  makeWaSafetySchema,
  toWaBulkUpdate,
  toWaLeadEditInput,
  toWaLeadEditValues,
  WA_FORM_LIMITS,
  WA_LEAD_STAGES,
  WA_SAFETY_CAPS,
  WA_SEND_KINDS,
  waAddLeadsDefaults,
  waAiMessageDefaults,
  waBroadcastDefaults,
  waBulkEditDefaults,
  waLeadListDefaults,
  waMessageDefaults,
  type WaAddLeadsValues,
  type WaAiFilterValues,
  type WaAiMessageValues,
  type WaBroadcastValues,
  type WaBulkEditValues,
  type WaEditableLead,
  type WaLeadEditValues,
  type WaLeadListValues,
  type WaMessageValues,
  type WaResolveLogValues,
  type WaSafetyValues,
} from './wa-leads';
// CRM: naming an uploaded image or file (lead Logos & Images, Email Templates library).
export { makeMediaNameSchema, MEDIA_NAME_MAX, type MediaNameValues } from './media-name';
// CRM › Email Templates: theme, prompt injection, new template, test send, AI writer
// (CRM portal + Duncit CRM app).
export {
  EMAIL_THEME_COLOR_GROUPS,
  EMAIL_THEME_DARK_COLOR_FIELDS,
  EMAIL_THEME_FIELD_COPY,
  EMAIL_THEME_LIGHT_COLOR_FIELDS,
  EMAIL_THEME_RANGES,
  emailThemeToValues,
  makeEmailThemeSchema,
  type EmailThemeColorField,
  type EmailThemeRangeField,
  type EmailThemeSource,
  type EmailThemeValues,
} from './email-theme';
export {
  EMAIL_PROMPT_MAX,
  emailPromptPlaceholders,
  makeEmailPromptSchema,
  type EmailPromptValues,
} from './email-prompt';
export {
  EMAIL_TEMPLATE_TARGETS,
  emailAiRequestDefaults,
  emailTemplateCreateDefaults,
  emailTestSendDefaults,
  makeEmailAiRequestSchema,
  makeEmailTemplateCreateSchema,
  makeEmailTestSendSchema,
  toEmailTemplateCreateInput,
  type EmailAiRequestValues,
  type EmailTemplateCreateValues,
  type EmailTemplateTarget,
  type EmailTestSendValues,
} from './email-template';
export {
  HR_CONTACT_LIMITS,
  hrContactDefaults,
  hrContactValuesFrom,
  makeHrContactSchema,
  makeHrContactShape,
  refineHrEmergency,
  toHrContactOutput,
  type HrContactOutput,
  type HrContactValues,
} from './hr-contact';
export {
  leaveRequestDefaults,
  leaveSpanDays,
  leaveTypeDefaults,
  makeHolidaySchema,
  makeHrNoteSchema,
  makeLeaveAdjustmentSchema,
  makeLeaveRequestSchema,
  makeLeaveSettingsSchema,
  makeLeaveTypeSchema,
  toLeaveRequestInput,
  type HolidayValues,
  type HrNoteValues,
  type LeaveAdjustmentValues,
  type LeaveRequestOutput,
  type LeaveRequestValues,
  type LeaveSettingsValues,
  type LeaveTypeValues,
} from './hr-leave';
export {
  bankChangeDefaults,
  makeBankChangeSchema,
  toBankChangeInput,
  type BankChangeOutput,
  type BankChangeValues,
} from './hr-bank-change';
export {
  makePayrollAdjustmentSchema,
  makePayrollMonthSchema,
  makePayrollReleaseSchema,
  makePayrollSettingsSchema,
  payrollAdjustmentDefaults,
  type PayrollAdjustmentValues,
  type PayrollMonthValues,
  type PayrollReleaseValues,
  type PayrollSettingsValues,
} from './hr-payroll';
// "Select rows From to To" of a table's view (portals + Duncit CRM app).
export { makeRowRangeSchema, rowRangeDefaults, toRowRange, type RowRangeValues } from './row-range';
// Running a WhatsApp group: the web panel (@duncit/whatsapp-groups) and the Duncit CRM app.
export {
  isHttpsAddress,
  makeWaGroupCreateSchema,
  makeWaGroupPhonesSchema,
  makeWaGroupPostSchema,
  makeWaGroupSingleSchema,
  waGroupPhonesOf,
  type WaGroupCreateValues,
  type WaGroupFormMessages,
  type WaGroupPostValues,
  type WaGroupSingleKind,
  type WaGroupSingleValues,
} from './wa-group';
// Partner e-commerce brands: the onboarding wizard, Razorpay/ShipRocket connections, buyer
// returns and deletion requests — the Partner app and the native Brand Studio share these.
export {
  blankBrand,
  makeBrandSchema,
  toBrandFormValues,
  toBrandSaveInput,
  type BrandFormValues,
  type BrandSource,
} from './brand';
export {
  BRAND_STEP_FIELDS,
  brandAccountsReady,
  brandConsentSigned,
  brandReviewSections,
  brandStepLabels,
  brandStepProblems,
  makeBrandConsentSchema,
  toBrandWizardFacts,
  type BrandConsentSignValues,
  type BrandConsentSource,
  type BrandFormErrors,
  type BrandIntegrationsSource,
  type BrandReviewRow,
  type BrandReviewSection,
  type BrandServerFacts,
  type BrandStepProblems,
} from './brand-wizard-steps';
export {
  CONNECTION_LABEL_MAX,
  PRODUCTION_USER_FIELDS,
  connectionToValues,
  integrationDefaults,
  integrationFields,
  integrationIntro,
  integrationTitle,
  makeConnectionSchema,
  makeIntegrationSchema,
  sandboxFields,
  toConnectionInput,
  toRazorpayInput,
  toShiprocketInput,
  type ConnectionFormValues,
  type IntegrationFieldDef,
  type IntegrationFormValues,
  type IntegrationProvider,
  type IntegrationStatusSource,
} from './brand-integration';
export {
  INTEGRATION_LINKS,
  courierWebhookUrl,
  integrationGuide,
  type IntegrationGuideLink,
  type IntegrationGuideSteps,
} from './brand-integration-guide';
export {
  DECISION_NOTE_MAX,
  makeReturnDecisionSchema,
  returnDecisionDefaults,
  returnDecisionNote,
  type ReturnDecision,
  type ReturnDecisionValues,
} from './return-decision';
export {
  DELETION_MODES,
  DELETION_REASON_MAX,
  deletionDateHint,
  deletionDefaults,
  makeDeletionRequestSchema,
  toDeletionRequestInput,
  type DeletionMode,
  type DeletionRequestValues,
} from './catalog-deletion';
export {
  EMPTY_LISTING_CATEGORY,
  GST_RATE_OPTIONS,
  DEFAULT_GST_RATE,
  gstRateOptions,
  emptyVariant,
  emptyListingValues,
  PRODUCT_LISTING_STEP_FIELDS,
  generateVariants,
  productToValues,
  toSubmitInput,
  buildProductModerationInput,
  productViolationTarget,
  isLowStock,
  type ListingCategoryRow,
  type VariantOptionValue,
  type ProductOptionValues,
  type ProductVariantValues,
  type ProductListingValues,
  type ProductListingDeliveryTarget,
  type ListingVariantSource,
  type ListingCategorySource,
  type ProductListingSource,
  COMMISSION_RANGE,
} from './product-listing';
export {
  productListingSchema,
  listingRules,
  makeProductListingSchema,
  RETURN_WINDOW_MAX_DAYS,
  makeProductSettingsSchema,
  type ListingRuleValues,
  type ProductSettingsValues,
} from './product-listing-schema';
export {
  ECOMM_MANAGER_ROLE,
  canManageProductListings,
  canPauseListing,
  listingActions,
  listingDeliveryLabel,
  listingPauseDialog,
  listingState,
  listingStateLabel,
  listingStepLabels,
  pickupUnusableReason,
  variantParcelLine,
  variantValuesKey,
  type ListingAction,
  type ListingActionKey,
  type ListingRowSource,
  type ListingState,
  type PickupAddressSource,
} from './product-listing-actions';
export {
  NO_OWN_OPTION_CAP,
  addOwnEntry,
  makeOpeningHoursSchema,
  makeOwnEntrySchema,
  matchesSearch,
  openingHoursSummary,
  openingHoursValues,
  optionKey,
  ownEntriesOf,
  ownOptionLimitsOf,
  ownOptionListView,
  toOpeningHoursInput,
  toggleOption,
  type OpeningHoursSource,
  type OpeningHoursValues,
  type OwnEntryValues,
  type OwnOptionLimits,
  type OwnOptionListView,
} from './venue-setup';
export {
  BLANK_VENUE_SPACE,
  SPACE_OTHER,
  SPACE_TABLE,
  makeVenueSpaceSchema,
  makeVenueTypeSchema,
  onlyDigits,
  spaceKindLabel,
  spaceSummary,
  spacesTotal,
  takenSpaceNames,
  toVenueSpaceInput,
  venueSpaceValues,
  venueSpacesOf,
  withSpace,
  withoutSpace,
  type VenueSpaceLimits,
  type VenueSpaceSource,
  type VenueSpaceValues,
  type VenueTypeValues,
} from './venue-spaces';
export {
  emptyWarehouseValues,
  toSaveWarehouseVariables,
  warehouseSchema,
  warehouseToValues,
  type WarehouseFormValues,
  type WarehouseSource,
} from './warehouse';
// A share link to the Admin console's Real-Time Users dashboard, and opening a password one.
export {
  LIVE_LINK_ACCESS,
  LIVE_LINK_EXPIRY_DAYS,
  LIVE_LINK_EXPIRY_MAX,
  LIVE_LINK_EXPIRY_MIN,
  LIVE_LINK_LABEL_MAX,
  LIVE_LINK_PASSWORD_MAX,
  LIVE_LINK_PASSWORD_MIN,
  liveLinkDefaults,
  liveLinkUnlockDefaults,
  makeLiveLinkSchema,
  makeLiveLinkUnlockSchema,
  type LiveLinkAccess,
  type LiveLinkUnlockValues,
  type LiveLinkValues,
} from './live-dashboard-link';
// CRM › Leads › Settings › Lead Stages: a lead type's pipeline and the AI goal box (CRM portal + Duncit CRM app).
export {
  crmLeadStagesDefaults,
  makeCrmLeadStagesSchema,
  makeCrmStageGoalSchema,
  makeCrmStageSchema,
  toSaveCrmLeadStagesInput,
  type CrmLeadStagesValues,
} from './crm-lead-stages';
// Admin › Login Pages: an app's Getting started pictures (server twin: settings/studioLoginSlides.ts).
export {
  STUDIO_LOGIN_SLIDES_MAX,
  fromStudioLoginSlideUrls,
  makeStudioLoginSlidesSchema,
  MEMBER_INTRO_SLIDES_MAX,
  studioLoginSlidesDefaults,
  toStudioLoginSlideUrls,
  type StudioLoginSlidesValues,
} from './studio-login-slides';
// Website › Apps: an app's page on duncit.com/apps (server twin: content/appPage/appPage.validator.ts).
export {
  APP_PAGE_ABOUT_MAX,
  APP_PAGE_HIGHLIGHTS_MAX,
  APP_PAGE_HIGHLIGHT_MAX,
  APP_PAGE_PROMO_MAX_SEC,
  APP_PAGE_SCREENSHOTS_MAX,
  APP_PAGE_TAGLINE_MAX,
  appPageDefaults,
  appPageMessages,
  makeAppPageSchema,
  type AppPageMessages,
  type AppPageValues,
} from './app-page';
// Website portal › Banners: a top strip or a page banner (server twin: websiteExperience/banners/wxBanner.validator.ts).
export {
  BANNER_KINDS,
  BANNER_POSITIONS,
  BANNER_SITES,
  BANNER_THEMES,
  isBannerPagePattern,
  makeWebsiteBannerSchema,
  MARQUEE_DIRECTIONS,
  MARQUEE_SPEEDS,
  PAGE_BANNER_STYLES,
  STRIP_ANIMATIONS,
  STRIP_ICONS,
  WEBSITE_BANNER_LIMITS,
  websiteBannerDefaults,
  websiteBannerMessages,
  type BannerKind,
  type WebsiteBannerMessages,
  type WebsiteBannerValues,
} from './website-banner';
// Website › Apps › Subtitles: one caption track's cues (server twin: content/videoCaption/videoCaption.validator.ts).
export { captionCueMessages, makeCaptionCuesSchema, type CaptionCueMessages, type CaptionCuesValues } from './video-captions';
// Learning console › Video uploads and the comments under a video (the server and the `learning` MCP connector apply the same limits).
export {
  LEARNING_COMMENT_MAX,
  LEARNING_COMMENT_REASON_MAX,
  LEARNING_PORTAL_KEYS,
  LEARNING_VIDEO_AUDIENCE,
  LEARNING_VIDEO_LIMITS,
  LEARNING_VIDEO_STATUSES,
  LEARNING_VIDEO_TOPIC,
  learningVideoMessages,
  makeLearningCommentRemovalSchema,
  makeLearningCommentSchema,
  makeLearningVideoSchema,
  type LearningCommentRemovalValues,
  type LearningCommentValues,
  type LearningPortalKey,
  type LearningVideoMessages,
  type LearningVideoOutput,
  type LearningVideoValues,
} from './learning-video';
// Learning › Ask AI: the question box (the server and the `learning` MCP connector apply the same limits).
export { LEARNING_ASK_MAX, LEARNING_ASK_MIN, makeLearningAskSchema, type LearningAskValues } from './learning-ask';
// Venue Smart: a table, a device's name, a camera's name and a network camera's address (server twins: venueTable, venueDevice, venueCamera validators).
export {
  addVenueCameraDefaults,
  isCleanCameraPath,
  isCameraCredentialPair,
  isLanCameraHost,
  isNumberBetween,
  makeAddVenueCameraSchema,
  makeVenueCameraAddressSchema,
  makeVenueCameraNameSchema,
  makeVenueDeviceNameSchema,
  makeVenueTableSchema,
  readdressedVenueCameraInput,
  toSaveVenueTableInput,
  toVenueCameraInput,
  toVenueTableAutomationInput,
  VENUE_CAMERA_TEXT_MAX,
  VENUE_CHANNELS_AT_ONCE,
  VENUE_DEVICE_NAME_MAX,
  VENUE_TABLE_LIMITS,
  venueCameraAddressDefaults,
  venueCameraChannels,
  venueTableFormDefaults,
  type AddVenueCameraValues,
  type EditableVenueTable,
  type VenueCameraNameValues,
  type VenueDeviceNameValues,
  type VenueTableFormValues,
} from './venue-smart';
// Venue Smart camera set-up: reading a camera's QR, several recorder channels at once, a table zone's waiting times.
export {
  makeVenueZoneWaitsSchema,
  readCameraQr,
  toVenueCameraInputs,
  toVenueZoneWaits,
  VENUE_ZONE_WAITS,
  venueZoneWaitsDefaults,
  type CameraQrAddress,
  type VenueZoneWaits,
  type VenueZoneWaitsValues,
} from './venue-camera-setup';
// Engagement console: a call logged with a partner, a Marketing audience made from partners, and the inactive window (the server's own limits).
export {
  ENGAGEMENT_AUDIENCE_DESCRIPTION_MAX,
  ENGAGEMENT_AUDIENCE_MAX_PARTNERS,
  ENGAGEMENT_AUDIENCE_NAME_MAX,
  ENGAGEMENT_CALL_MINUTES_MAX,
  ENGAGEMENT_CALL_OUTCOMES,
  ENGAGEMENT_INACTIVE_DAYS,
  ENGAGEMENT_NOTE_MAX,
  makeEngagementAudienceSchema,
  makeEngagementCallLogSchema,
  makeEngagementSettingsSchema,
  type EngagementAudienceValues,
  type EngagementCallLogOutput,
  type EngagementCallLogValues,
  type EngagementCallOutcome,
  type EngagementSettingsOutput,
  type EngagementSettingsValues,
} from './engagement-partner';
// Duncit Meeting Notetaker: send the bot to a Google Meet, edit its notes, and the Tech console's engine settings (@duncit/notetaker).
export {
  NOTETAKER_LANGUAGES,
  NOTETAKER_LIMITS,
  NOTETAKER_NOTE_LISTS,
  NOTETAKER_SETTINGS_BOUNDS,
  NOTETAKER_SOURCE_KEYS,
  NOTETAKER_WHEN,
  makeNotetakerNotesSchema,
  makeNotetakerScheduleSchema,
  makeNotetakerSettingsSchema,
  notetakerScheduleDefaults,
  toNotetakerNotesInput,
  toNotetakerNotesValues,
  toNotetakerScheduleInput,
  toNotetakerSettingsValues,
  type NotetakerActionItemShape,
  type NotetakerLanguage,
  type NotetakerNoteList,
  type NotetakerNotesShape,
  type NotetakerNotesValues,
  type NotetakerScheduleLink,
  type NotetakerScheduleValues,
  type NotetakerSettingsNumberField,
  type NotetakerSettingsOutput,
  type NotetakerSettingsValues,
  type NotetakerSourceKey,
  type NotetakerStoredSettings,
} from './notetaker';
export {
  NOTETAKER_DELIVERY_CHANNELS,
  NOTETAKER_DELIVERY_CONTENTS,
  NOTETAKER_DELIVERY_LIMITS,
  NOTETAKER_DELIVERY_SCHEDULES,
  NOTETAKER_DELIVERY_TRIGGERS,
  NOTETAKER_MOM_SECTIONS,
  NOTETAKER_NOTES_LANGUAGES,
  blankDeliveryRule,
  makeNotetakerDeliveryRuleSchema,
  newDeliveryRuleId,
  splitTargets,
  targetProblemKey,
  toDeliveryRuleValues,
  whatsappDigits,
  type NotetakerDeliveryChannelKey,
  type NotetakerDeliveryRuleValues,
  type NotetakerDeliveryStatusKey,
  type NotetakerMomSection,
  type NotetakerNotesLanguage,
  type NotetakerStoredDeliveryRule,
} from './notetaker-deliveries';
export {
  COMPLAINT_RESOLUTION_MAX,
  LEGAL_DETAILS_FIELDS,
  makeComplaintAnswerSchema,
  makeLegalDetailsSchema,
  missingLegalDetails,
  toLegalDetailsValues,
  type ComplaintAnswerValues,
  type LegalDetailsField,
  type LegalDetailsKind,
  type LegalDetailsValues,
} from './legal-details';
export * from './venue-registration';

export {
  AD_DURATION_FALLBACK,
  AD_MEDIA_TYPE_VALUES,
  AD_POSITION_VALUES,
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
  type AdMediaType,
  type AdPosition,
  type AdPricing,
  type AdPricingRateKey,
  type AdRequestFormValues,
  type AdRequestStatus,
  type AdTranslate,
  type SubmitAdRequestInput,
} from './ad-request';

export {
  hostVenueFixDefaults,
  hostVenueFixInput,
  makeHostVenueFixSchema,
  type HostVenueFixValues,
  type HostVenueStored,
} from './host-venue-fix';

export { makeOrderItemIssueSchema } from './order-item-issue';
