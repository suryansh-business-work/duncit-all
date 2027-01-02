import { wordsOf } from './naming';

/**
 * How dangerous a tool is, derived from what it is (query or mutation) and
 * what it is called. It decides the MCP annotations an AI client shows the
 * person, whether a reason is required, and whether the tool insists on an
 * explicit confirmation before it runs.
 *
 *   READ         a query — no change anywhere.
 *   WRITE        a mutation that creates or edits.
 *   DESTRUCTIVE  a mutation that removes, cancels, refunds, overwrites or takes
 *                something away — the kind a person must say yes to first.
 */

export type ToolRisk = 'READ' | 'WRITE' | 'DESTRUCTIVE';
export type OperationKind = 'QUERY' | 'MUTATION';

const DESTRUCTIVE_WORDS = new Set([
  'delete',
  'remove',
  'cancel',
  'revoke',
  'purge',
  'drop',
  'reject',
  'decline',
  'ban',
  'block',
  'deactivate',
  'archive',
  'wipe',
  'reset',
  'clear',
  'disable',
  'terminate',
  'refund',
  'unpublish',
  'hide',
  'suspend',
  'lock',
  'kick',
  'expire',
  'void',
  'restore',
  'overwrite',
  'replace',
  'clone',
  'rollback',
  'backfill',
  'migrate',
  'unassign',
  'withdraw',
]);

/**
 * Not destructive, but consequential enough that a person must say yes first:
 * approvals, money moving, and powers handed to someone.
 */
const CONFIRM_WORDS = new Set([
  'approve',
  'settle',
  'pay',
  'payout',
  'release',
  'transfer',
  'credit',
  'debit',
  'grant',
  'promote',
  'impersonate',
]);

/**
 * Mutations whose NAME carries none of the words above but which still mint
 * value or act on a person live. Named one by one, because the word itself
 * ("generate", "control") is harmless on every other tool that uses it.
 * `controlCrmCall` mutes, holds or hangs up a phone call in progress.
 * `enableAiPromptPublicShare` makes a prompt readable by anyone with the link.
 */
const CONFIRM_FIELDS = new Set([
  // Learning: ticks a video as watched by hand (a claim about the person's own training that shows up
  // in their report) and publishes or unpublishes up to 500 videos at once.
  'setLearningCompleted',
  'setLearningVideosStatus',
  // Approving puts a pod at a host's own venue on sale; rejecting sends it back to the host.
  'decideHostVenueReview',
  // Mints a discount code and pushes it to members' phones at once; the console asks first too.
  'sendTimedOffer',
  // Sends ₹1 to a partner's saved bank account or UPI ID through Razorpay: real money leaves Duncit.
  'startRecordBankCheck',
  // Not accepting gives up the caller's own paid booking: the seat, the ticket and its unsent products go.
  'answerPodScheduleChange',
  // Rings a partner's own phone through Duncit's line, recorded: a real call to a real person.
  'startEngagementCall',
  // Pushes a notice to every phone on an older version of an app: real people, at once.
  'notifyOutdatedAppUsers',
  // Rewrites an app's public page on Google Play or the App Store: what everyone browsing the store sees.
  'publishStoreListing',
  // Uploads the store images kept in the repository and sends the listing to Google Play or the App Store.
  'syncStoreAssets',
  // Decides where an app is sold: the next App Store release is set to it.
  'setMobileAvailability',
  // An order a staff member places for a shopper (it can spend coins), a repeat order that
  // charges again on its own, and a table's food order: each is money the person agreed to.
  'storePlaceOrder',
  'storeCreateSubscription',
  'placeVenueFoodOrder',
  // What every venue is asked to pay from now on, on the website and in the apps.
  'updateVenuePlanPrice',
  // OpenWA: who may use the gateway and how fast, the webhook every event arrives by, and a sweep of live reads.
  'updateOpenwaSettings',
  'openwaEnsureWebhooks',
  'runOpenwaLiveChecks',
  // Clickstream & Behaviour: what every app collects, who may watch, how long data is kept,
  // and jobs that delete data on a schedule. High-risk configuration (spec section 17).
  'updateClickstreamConfig',
  'toggleClickstreamFeature',
  'manageClickstreamSampling',
  'manageClickstreamExclusions',
  'saveClickstreamRule',
  'importClickstreamConfig',
  'updateClickstreamRetention',
  'manageClickstreamStorageLimits',
  'manageClickstreamScheduler',
  'runClickstreamJob',
  'saveClickstreamAccess',
  'compareClickstreamSession',
  // How every search on every app and portal is answered from then on, and jobs that rebuild all of it.
  'setSearchEngineMode',
  'setSearchEngineSynonyms',
  'rebuildSearchIndexes',
  'rollBackSearchIndex',
  // What every AI feature runs on, and so what OpenAI bills from then on.
  'setOpenAiDefaultModel',
  // The Publishing Guard: one switch stops every post from going out, and its limits decide what may be scheduled at all.
  'setSocialPublishingStopped',
  'saveSocialPublishGuard',
  // Duncit's own social profiles: a save changes every website, app and portal at once.
  'saveBrandSocialLinks',
  // Which outside vendor receives people's PAN and Aadhaar numbers (and bills per check), and the daily caps.
  'updateVerificationSettings',
  // What every recording is read with, where recordings may be sent, and how long words are kept.
  'activateWhisperModel',
  'updateSpeechSettings',
  'updateSpeechIntegration',
  'setOpenAiModelEnabled',
  'setOpenAiModelEffort',
  // AI usage limits: who may spend Duncit's AI money and how much, whose AI is
  // switched off, and asking the admins for more (it emails all of them).
  'updateAiLimitSettings',
  'setAiLimit',
  'addAiLimitExtra',
  'setAiLimitBlocked',
  'resetAiLimit',
  'decideAiLimitRequest',
  'requestMoreAiUsage',
  // Workflows: these make things happen (now, or again and again by themselves), or spend AI.
  'runWorkflow',
  'rerunWorkflow',
  'retryWorkflowRun',
  'revertWorkflowRun',
  'setWorkflowStatus',
  'createWorkflowSchedule',
  'updateWorkflowSchedule',
  'resumeAllWorkflows',
  'generateWorkflow',
  'reviseWorkflow',
  'improveWorkflow',
  // Mobile applications: these send an app to a store, or change who gets what is
  // already there. The confirmation says a person checked the store themselves.
  'pushAppBuildToPlayStore',
  'pushAppBuildToAppStore',
  'submitLatestBuildToStore',
  'changePlayRollout',
  'addTestFlightBuildToGroup',
  'updateMobileDistribution',
  'applyMobileOwnership',
  // A new Apple certificate, of which an account holds only a few; and a CI run
  // that can also send its AAB to Google Play internal testing.
  'generateIosSigning',
  'triggerAppBuild',
  'generatePhysicalGiftCards',
  // Gift card orders: booking spends the ShipRocket wallet and sends a courier;
  // stock and the default design change what every member can buy; "printed"
  // releases an order for shipping.
  'bookGiftCardOrderShipment',
  'adjustGiftCardDesignStock',
  'setDefaultGiftCardDesign',
  // Commission offers give Duncit's own revenue away, and publishing one (or
  // adding to a published one) emails and messages everybody on it.
  'setCommissionOfferStatus',
  'addCommissionOfferMembers',
  'updateCommissionOffer',
  'resendCommissionOfferMessages',
  // Money and what Duncit charges: coins minted or taken by hand, a member's own
  // withdrawal, a pod settled, an expense claim decided, a pay revision, and the
  // commissions and deductions every later settlement uses.
  'adjustUserCoins',
  // Asks for an account to be deleted: the person's own, but not to be undone.
  'submitAccountDeletionRequest',
  'requestWithdrawal',
  'completePodSettlement',
  'reviewEmployeeExpense',
  'addHrCompensation',
  'updateFinanceSettings',
  // Whether any GST is charged at all on every new bill.
  'updateGstRegistration',
  // Which GST rate every new bill of each kind is charged, and Duncit's GSTIN and TAN.
  'updateGstSetup',
  // How much TDS and TCS is held back from every partner's payout.
  'updateTaxDeductionSettings',
  'setHostDeductions',
  'setVenueDeductions',
  'setClubAdminCommission',
  'setBrandCommission',
  // What buyers are charged for delivery, and what they may send back.
  'saveBrandPodShopPolicy',
  // Powers handed to a person.
  'assignUserRoles',
  'addUserRole',
  'updateRole',
  // A shell command in the API container, and a container going down.
  'techExec',
  'techRestartContainer',
  // A video reaching members, paid speech, and a live application.
  'publishSimulatorVideo',
  'unpublishSimulatorVideo',
  'generateSimulatorNarration',
  // One call that reaches many people at once, or the public as the brand. A
  // campaign that is saved can start in the same call, and resuming or trying one
  // again writes to people too; pausing one is always safe.
  'createMarketingCampaign',
  'sendMarketingCampaign',
  'sendWaCampaign',
  'sendAisensyCampaign',
  // A club group hears these; the global stop silences every club at once.
  'saveClubWhatsappSettings',
  'sendClubWhatsappTest',
  'announcePodOnWhatsapp',
  // Writes to every follower of a club at once.
  'messageClubWhatsappFollowers',
  'setClubWhatsappGlobalStop',
  // A WhatsApp group changes on the spot for everyone in it.
  'waCreateGroup',
  // WhatsApp bots: a live run writes to a real person; a test with delivery on does too;
  // activating a bot or switching it on for a number makes it answer everyone who writes there.
  'startAutomationRun',
  'startAutomationTest',
  'resumeAutomationTest',
  'setAutomationFlowStatus',
  'setWhatsappBotNumbers',
  'waAddGroupMembers',
  'waRemoveGroupMembers',
  'waPromoteGroupAdmins',
  'waDemoteGroupAdmins',
  'waRenameGroup',
  'waSetGroupDescription',
  'waSetGroupPicture',
  'waResetGroupInviteLink',
  'waPostToGroup',
  'saveEmailCampaign',
  'saveWhatsappCampaign',
  'saveAppCampaign',
  'saveSocialCampaign',
  'launchCampaign',
  'resumeCampaign',
  'retryCampaign',
  // What members see stops being shown.
  'endCampaign',
  // A real email to whoever is named, and a real push to the caller's phone.
  'sendEmailCampaignTest',
  'sendAppCampaignTest',
  'sendWhatsappCampaignTest',
  // A failed WhatsApp message sent again: a new, paid message to a real person.
  'retryWhatsappMessage',
  // A stored webhook post applied again to a message's delivery record.
  'replayAisensyWebhook',
  // How every campaign runs from then on, and what a WhatsApp message is costed at.
  'updateCampaignSettings',
  // Somebody else's yes or no to marketing, on the team's word.
  'recordAddressConsent',
  'updateWhatsappRates',
  'applyObservedWhatsappRates',
  'sendLocationLaunchMessage',
  'shareScheduledSocialPostNow',
  // Switching a boost on spends the ad account's money.
  'startSocialBoost',
  // When the brand's posts go out: a minute from now is as good as now.
  'rescheduleSocialPosts',
  // What an AI may do, and the decision on what one prepared.
  'decideMarketingRun',
  'setAskDuncitKillSwitch',
  'setAskDuncitToolAccess',
  'updateAskDuncitControl',
  'updateAskDuncitRolePolicy',
  'updateAskDuncitGuard',
  'updateAskDuncitUserAccess',
  'setAskDuncitUserToolAccess',
  // What every answer is told from then on.
  'updateAskDuncitContext',
  'createAskDuncitContextBlock',
  'updateAskDuncitContextBlock',
  'intelSetToolClass',
  'intelUpdateSettings',
  'markGiftCardOrderPrinted',
  'controlCrmCall',
  'enableAiPromptPublicShare',
  // A Real-Time Dashboard share link can open the live member figures to anyone with it.
  'createLiveDashboardLink',
  // Approving makes a failed payment refundable; rejecting or closing one as not
  // refundable resolves the buyer's ticket and tells them so.
  'reviewFailedPayment',
  'markFailedPaymentNotRefundable',
  // Money leaving the company's bank account. "withdrawal" is not the word
  // "withdraw", so the keyword rules would let these run unconfirmed.
  'decideWithdrawal',
  'reviewWithdrawal',
  'sendMoney',
  // CRM WhatsApp: a message or a bulk send reaches real people from the company's
  // own number, the limits are what keeps that number from being restricted, and
  // the bulk changes cover every lead a filter matches. (A list is deleted by the
  // word "delete"; pausing is always safe.)
  'waSendMessage',
  'waCreateBroadcast',
  'waSetBroadcastStatus',
  'waSaveSafety',
  'waAddContactsToLeads',
  'waBulkUpdateLeads',
  'waStartAiTagging',
  // Rescores every CRM lead of a type with the new scoring model.
  'publishCrmLeadQualityConfig',
  // Strategic Onboarding: adds or links a CRM lead by hand, spends searches and AI tokens
  // again and again, and changes how every connection is scored.
  'syncStrategicCrm',
  'scheduleStrategicResearch',
  'updateStrategicSettings',
  // When every nearby list is made again by itself, and how wide a new one is.
  'updateStrategicNearbySettings',
  // Takes leads out of one CRM list and files them under another lead type.
  'moveCrmLeads',
  // Replaces a lead type's pipeline: removed stages' leads move to another stage
  // and every lead form, list and funnel changes with it.
  'saveCrmLeadStages',
  // Moves one lead to a later stage. A lead only moves forward, so the move
  // cannot be undone, by MCP or on any screen.
  'setCrmLeadStatus',
  // Reel Studio's AI calls run on Duncit's own model and voice keys. A chat
  // with its own subscription can make the same reel without them (writing the
  // spec itself and saving it with saveReelSpec), so the person must choose
  // which one pays before any of these runs — see REEL_ENGINE_RULE.
  'sendReelMessage',
  'generateReelIdeas',
  'generateReelScript',
  'generateReelVariants',
  'generateReelVoiceover',
  'generateReelSubtitles',
  'recommendNextReel',
  // Video Generation: Deep Think runs on Duncit's own key; rendering takes over
  // the person's computer; building the edit replaces the reel's scenes; a
  // model switched on or off and a public video are everybody's.
  'planVideoGen',
  'generateVideoGenClips',
  'calibrateVideoGen',
  'buildVideoGenReel',
  'updateVideoGenModel',
  'setVideoGenShareVisibility',
  // Google Drive: a share hands a file to someone outside, a trash takes it out
  // of everyone's folders, and a move can take it out of a folder people share.
  // (Removing access and restoring are confirmed by their own words.)
  'shareGoogleDriveFile',
  'trashGoogleDriveFile',
  'moveGoogleDriveFile',
  // Which Google account Drive is reached as decides whose whole Drive every
  // Drive tool, reel and library folder works in; a disconnect also withdraws
  // Duncit's access at Google.
  'setGoogleDriveDefaultAccount',
  'disconnectGoogleDriveAccount',
  // HR: a hire grants the Employee console, an exit takes it away, a rehire
  // gives it back, and a bank change decides where a salary is paid.
  'hireHrEmployee',
  'scheduleHrEmployeeExit',
  'rehireHrEmployee',
  'restoreHrEmployeeAccess',
  'updateHrEmployeeBank',
  // HR payroll, leave and bank changes. A salary adjustment, a hold or sending
  // an approved run back changes what people are paid; turning the payroll
  // scheduler on drafts runs by itself; a leave decision can deduct unpaid days;
  // a bank-change decision or request decides where a salary goes.
  'addHrPayrollAdjustment',
  'holdHrPayrollLine',
  'unholdHrPayrollLine',
  'returnHrPayrollRun',
  'updateHrPayrollSettings',
  'decideLeaveRequest',
  'applyLeave',
  'adjustHrLeaveBalance',
  'decideHrBankChangeRequest',
  'requestMyBankChange',
  // The social Inbox writing to a real person as the brand: a direct message,
  // and a public reply under their comment. An agent drafts; a person agrees.
  'sendSocialMessage',
  'replyToSocialComment',
  // A direct message to a person found by their ID or @username: the same write to a real person as the brand.
  'sendNewSocialMessage',
  // Words, a file or a place into somebody's chat, and taking a sent message back.
  'sendSocialChatMessage',
  'deleteSocialMessage',
  // Competitors: an internet search and a comparison spend search credits and AI,
  // and the settings decide how often both happen by themselves.
  'startCompetitorSearch',
  'runCompetitorAnalysis',
  'updateCompetitorSettings',
  // A file of people's private messages leaves the system.
  'exportSocialChats',
  // Followers: a message to one, or queued for several; a paid read of X's list;
  // a file that can mark people as having left; and the limits all of it keeps to.
  'sendSocialFollowerMessage',
  'queueSocialFollowerMessages',
  'readSocialFollowers',
  'importSocialFollowers',
  'updateSocialFollowerSettings',
  // An auto-reply rule then writes to real people with no one pressing Send
  // (a trusted rule skips Approvals), so making or changing one is agreed first.
  // The AI then answers one chat, or every chat, with no one pressing Send.
  'setSocialAutoReply',
  'updateSocialDmAutomation',
  'createSocialAutoReplyRule',
  'updateSocialAutoReplyRule',
  // The comment automation then answers people in public, or takes their
  // comments down, with no one pressing a button (an approval can be off too).
  'updateSocialCommentSettings',
  // Overwrites the Meta app's own Webhooks setting (the URL Meta calls for
  // every Instagram and Page event), so the person agrees first.
  'registerSocialWebhook',
  // Turning it off lets every Duncit CRM app sign-in skip Security
  // Verification (location + consent), so a person agrees first.
  'updateCrmAppSettings',
  // Website Campaigns and Occasions: these change what every visitor of a website
  // sees at once, or how often visitors may be interrupted.
  'publishWebsiteCampaign',
  'scheduleWebsiteCampaign',
  'pauseWebsiteCampaign',
  'resumeWebsiteCampaign',
  'setWebsiteCampaignWinner',
  'publishWebsiteOccasion',
  'scheduleWebsiteOccasion',
  'pauseWebsiteOccasion',
  'resumeWebsiteOccasion',
  'setWebsiteOccasionEnabled',
  'setWebsiteExperienceSwitch',
  'updateWebsiteExperienceSafeguards',
  // Website portal › Banners: a strip or banner that is on shows to every visitor at once.
  'createWebsiteBanner',
  'updateWebsiteBanner',
  'setWebsiteBannerEnabled',
  // Venue-offer pricing switches decide whether the venue's GST and Duncit's
  // commission sit inside an offered price or on top — what every new venue
  // offer costs a pod and pays the venue — so a person agrees first.
  'setVenuePricingInclusion',
  'setHostPricingInclusion',
  // Reported content: taking it down removes it for everyone and writes to the
  // reporters and the owner; the mail is Legal writing to one of them.
  'takeDownReportedContent',
  'sendContentReportMail',
  // "deny" is none of the words above: a seller's pickup address is turned down.
  'denyWarehouseRequest',
  // A person's or a venue's standing.
  'adjustHealth',
  // A venue or a brand shown or hidden for everyone, and its owner told by email
  // and WhatsApp.
  'setVenueActive',
  // A table's new QR retires the sticker printed on it: guests scanning it reach nothing.
  'rotateVenueTableQr',
  'setEcommBrandActive',
  // How long every later deletion request keeps an account before it is erased.
  'updateAccountDeletionSettings',
  // Pod challenges: moving a challenge on, publishing its result and messaging
  // its people all happen live in front of everyone in the pod (the apps ask too).
  'transitionPodChallenge',
  'publishPodChallengeResult',
  'sendPodChallengeNotice',
  // A buyer's claim that money left their bank opens a refund case in Finance.
  'submitPaymentDeductionClaim',
  // Switching every message type at once can subscribe a member who opted out again.
  'setAllMyMailPreferences',
  'setAllMyWhatsappPreferences',
  // Siblings of approve, adjustHealth and setVenueActive: an approval turned down,
  // Slack: a channel the whole workspace sees, a renamed one, people added to one, a
  // bot post rewritten, and where a console's alerts land. (Archive, remove and delete
  // are destructive by name.)
  'createSlackChannel',
  'renameSlackChannel',
  'inviteToSlackChannel',
  'updateSlackMessage',
  'updateSlackAlertRoutes',
  // a person's standing edited, and a host shown or hidden for everyone.
  'denyRequest',
  'editAdjustment',
  'setHostActive',
  // Onboarding integrations: switching one off stops applicants on that channel at once; the
  // channel map moves applicant messages between AiSensy and OpenWA; a hook decides where
  // applicant events are posted; a test or a retry posts or messages for real.
  'updateOnboardingIntegration',
  'saveOnboardingChannelSettings',
  'saveOnboardingCallbackHook',
  'testOnboardingCallbackHook',
  'retryOnboardingDelivery',
  // Meeting Notetaker: a review and a resend message people outside Duncit (email, Slack, WhatsApp) with
  // the meeting's notes, and the settings decide who gets them from then on.
  'reviewNotetakerNotes',
  'retryNotetakerDelivery',
  'updateNotetakerSettings',
  // MCP coverage audit (2026-12-11): each of these reaches a real person outside Duncit or moves
  // value, yet asked nobody. A lead's call or email dials or mails that person for real (an AI
  // call puts an AI voice on the line); a notification can push to every member's phone at once;
  // a WhatsApp campaign retry messages its failed recipients again; and the coin settings and
  // withdrawal floors decide what every member's coins are worth and when anyone can be paid.
  'callVenueLeadContact',
  'callHostLeadContact',
  'callEcommLeadContact',
  'callCrmLeadContact',
  'emailVenueLeadContact',
  'emailHostLeadContact',
  'emailEcommLeadContact',
  'emailCrmLeadContact',
  'startCrmAiCall',
  'startCrmPortalCall',
  // Vobiz applications and numbers: a push rewrites where the carrier sends every call, an
  // attach or detach changes which application answers a real phone number.
  'pushTelephonyApp',
  'attachTelephonyNumber',
  'detachTelephonyNumber',
  'createNotification',
  'retryWaCampaign',
  'updateCoinSettings',
  'updateWithdrawalMinimums',
  // The same audit against the CA tax review pack (2026-12-07): settings that decide what every
  // buyer is charged or refunded, and the tax on it — the GST rate on venue food, GST on rental
  // deposits, a venue's cancellation refund tiers, gift card amounts and fees, and the pet store's
  // shipping and cash-on-delivery fees. (A commission offer is saved as a draft; going live asks.)
  'updateFoodTaxDefaults',
  'setVenueRentalDepositGst',
  'setVenueCancellationTrigger',
  'updateGiftCardSettings',
  'storeSaveSettings',
]);

/** Words that mean a mutation reaches people or systems outside Duncit. */
const OUTWARD_WORDS = new Set([
  'send',
  'notify',
  'email',
  'whatsapp',
  'sms',
  'broadcast',
  'publish',
  'campaign',
  'dispatch',
  'trigger',
  'invite',
  'remind',
  'post',
  'call',
  'push',
  'sync',
  'upload',
  'payout',
  'refund',
  'pay',
]);

/**
 * Mutations that message people although their name does not say so: publishing
 * a commission offer, or adding to a published one, emails, WhatsApps and
 * notifies everybody on it.
 */
const OUTWARD_FIELDS = new Set([
  'syncStoreAssets',
  // An in-app notice that is also pushed to people's phones (scope GLOBAL: every active member).
  'createNotification',
  // Google Drive: every change is made in Google's Drive, and a share can email the person.
  'createGoogleDriveFolder',
  'renameGoogleDriveFile',
  'moveGoogleDriveFile',
  'copyGoogleDriveFile',
  'shareGoogleDriveFile',
  'removeGoogleDrivePermission',
  'trashGoogleDriveFile',
  'restoreGoogleDriveFile',
  'uploadGoogleDriveFile',
  // A disconnect revokes Duncit's grant at Google.
  'disconnectGoogleDriveAccount',
  // WhatsApp bots: these write to real people, or ask AiSensy about a number.
  'startAutomationRun',
  'startAutomationTest',
  'resumeAutomationTest',
  'checkAisensyNumber',
  // App Web Simulator: these act on a real application in a real browser.
  'createSimulatorSession',
  'authenticateSimulatorSession',
  'runSimulatorSteps',
  'executeSimulatorScenario',
  // Video Generation: a public video can be watched by anyone with its link.
  'setVideoGenShareVisibility',
  'setCommissionOfferStatus',
  'addCommissionOfferMembers',
  'resendCommissionOfferMessages',
  // Mobile applications: these reach Google or Apple, and a logged rejection
  // goes out on Slack and email.
  'submitLatestBuildToStore',
  'changePlayRollout',
  'addTestFlightBuildToGroup',
  'disableTestFlightPublicLink',
  'generateIosSigning',
  'testMobileConnection',
  'checkMobileVisibility',
  'logStoreRejection',
  // Competitors: these ask Google, the networks and public websites.
  'startCompetitorSearch',
  'runCompetitorAnalysis',
  'createCompetitor',
  'addCompetitorCandidate',
  // Strategic Onboarding: these search Google and Instagram, or ask Google where a place is.
  'resolveStrategicLocation',
  'startStrategicResearch',
  'refreshStrategicResearch',
  'retryStrategicResearch',
  'scheduleStrategicResearch',
  'findStrategicNearby',
  'refreshStrategicNearby',
  'resolveStrategicNearbyCentre',
  'measureStrategicNearby',
  // Followers: asks the network for its list, or queues messages that go out on it.
  'readSocialFollowers',
  'queueSocialFollowerMessages',
  // Takes a person's comment off the network it was left on.
  'deleteSocialComment',
  // Website Occasions: what the public websites show. (A campaign's are outward by name.)
  'scheduleWebsiteOccasion',
  'pauseWebsiteOccasion',
  'resumeWebsiteOccasion',
  'archiveWebsiteOccasion',
  'rollbackWebsiteOccasion',
  'setWebsiteOccasionEnabled',
  'setWebsiteExperienceSwitch',
  // Website portal › Banners: what the public websites show, and in what order.
  'createWebsiteBanner',
  'updateWebsiteBanner',
  'setWebsiteBannerEnabled',
  'setWebsiteBannerPriority',
  // Slack: every channel change happens in the Slack workspace.
  'createSlackChannel',
  'renameSlackChannel',
  'setSlackChannelTopic',
  'setSlackChannelPurpose',
  'archiveSlackChannel',
  'removeFromSlackChannel',
  'updateSlackMessage',
  'deleteSlackMessage',
  // Onboarding: a test posts to the partner's URL; a retry posts or sends a WhatsApp message again.
  'testOnboardingCallbackHook',
  'retryOnboardingDelivery',
  // Meeting Notetaker: a review sends the console's rules, a resend sends one message again.
  'reviewNotetakerNotes',
  'retryNotetakerDelivery',
  // Mints a discount code and pushes it to members' phones at once: it cannot be unsent.
  'sendTimedOffer',
  // The host is told the decision on their external venue.
  'decideHostVenueReview',
  // Asks Google and the AI about the place again.
  'recheckHostVenueReview',
]);

export function riskOf(kind: OperationKind, fieldName: string): ToolRisk {
  if (kind === 'QUERY') return 'READ';
  return wordsOf(fieldName).some((word) => DESTRUCTIVE_WORDS.has(word)) ? 'DESTRUCTIVE' : 'WRITE';
}

/** Whether the tool refuses to run until `mcp_confirm: true` says the person agreed. */
export function needsConfirmation(kind: OperationKind, fieldName: string): boolean {
  if (riskOf(kind, fieldName) === 'DESTRUCTIVE') return true;
  if (kind === 'MUTATION' && CONFIRM_FIELDS.has(fieldName)) return true;
  return kind === 'MUTATION' && wordsOf(fieldName).some((word) => CONFIRM_WORDS.has(word));
}

/** Whether a mutation has effects beyond Duncit's own database (MCP openWorldHint). */
export function reachesOutside(kind: OperationKind, fieldName: string): boolean {
  if (kind === 'QUERY') return false;
  return OUTWARD_FIELDS.has(fieldName) || wordsOf(fieldName).some((word) => OUTWARD_WORDS.has(word));
}
