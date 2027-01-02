/**
 * Operations a console's own screens send whose module is filed under another
 * console's category, keyed by the CONNECTOR that lists them (`tech`, `crm`…)
 * and then `QUERY:name` / `MUTATION:name`.
 *
 * Filed by module alone, a connector could reach none of these, so an agent on
 * it could not do everything its console does — Tech's connector, for one, had
 * no tool for the OpenAI models page. Each tool keeps its name and its own
 * category and is listed on one more connector; the resolver behind it still
 * decides who may run it, exactly as it does for the console.
 *
 * Keyed by connector, never by category: some categories are also served to the
 * member and partner apps (`legal`, `support`, `pods`…), and lending a console
 * tool to the whole category would list it there too. The member app (`app`) is
 * lent only what its own screens send, less APP_PERSON_ONLY. `CONSOLE_SHARED_FIELDS`
 * (self-service.ts) is the older, category-keyed list; the consoles in it own
 * their category.
 *
 * Kept in step with every console by portal-parity.unit.test.ts, which reads
 * the operations the consoles' sources send and fails on one a connector cannot
 * reach, and on an entry nothing sends any more.
 */
export const CONNECTOR_SHARED_FIELDS: ReadonlyMap<string, ReadonlySet<string>> = new Map<string, ReadonlySet<string>>([
  [
    'admin',
    // User (its Chats tab included), location and Something For You pages read and write other consoles’ modules;
    // the Real-Time Dashboard reads Analytics' live users and makes its share links; Studio apps lists Tech's store apps.
    new Set([
      'QUERY:coinTransactionsTable',
      'QUERY:contactSubmissions',
      'QUERY:dashboardTotals',
      'QUERY:liveDashboardLinks',
      'QUERY:liveUsersDashboard',
      'QUERY:me',
      'QUERY:paymentsTable',
      'QUERY:socialChatHistory',
      'QUERY:socialChatHistoryThread',
      'QUERY:somethingForYouItems',
      'QUERY:studioApps',
      'QUERY:userActivityYear',
      'QUERY:userAppTime',
      'QUERY:userCampaignEvents',
      'QUERY:userCampaignSummary',
      'QUERY:userCampaigns',
      'QUERY:userClickstream',
      'QUERY:userFinanceSummary',
      'QUERY:userProductOrdersTable',
      'QUERY:userRefundsTable',
      'QUERY:userSurveyResponses',
      'QUERY:userExternalSurveyResponses',
      'QUERY:userWhatsappMessageLogs',
      // A user's Strategic Network tab (Onboarding), from @duncit/strategic-network.
      'QUERY:strategicContact',
      'QUERY:strategicEntity',
      'QUERY:strategicLeadNetwork',
      'QUERY:strategicMapNetwork',
      'QUERY:strategicResearchJob',
      'QUERY:strategicResearchJobs',
      'QUERY:strategicResultsTable',
      'QUERY:strategicScoreEvidence',
      'QUERY:strategicUserNetwork',
      'MUTATION:calculateStrategicCompatibility',
      'MUTATION:cancelStrategicResearch',
      'MUTATION:refreshStrategicResearch',
      'MUTATION:refreshStrategicRoute',
      'MUTATION:resolveStrategicLocation',
      'MUTATION:retryStrategicResearch',
      'MUTATION:syncStrategicCrm',
      'MUTATION:aiFillLocationAreas',
      'MUTATION:createLiveDashboardLink',
      'MUTATION:createSomethingForYouItem',
      'MUTATION:deleteSomethingForYouItem',
      'MUTATION:deleteUserActivityDay',
      'MUTATION:deleteUserActivityYear',
      'MUTATION:revokeLiveDashboardLink',
      'MUTATION:updateMyProfile',
      'MUTATION:updateSomethingForYouItem',
    ]),
  ],
  [
    'app',
    // What the member app and mWeb send that no connector of a plain member
    // reached: pod challenges, a host's previews, message preferences, uploads,
    // the member's own bookings, onboarding meetings and lookups, and the
    // studio's banner kit, a brand's change log, Discover nearby's location and the
    // studio apps' store links (Get the app), their splash, a Learnings video's
    // subtitles, whether the Pod Shop takes orders yet and the slides a first
    // visit sees before signing in.
    new Set([
      'QUERY:accountDeletionSettings',
      'QUERY:activeSurveyFor',
      'QUERY:availableCouponsForPod',
      'QUERY:checkoutQuote',
      'QUERY:entityChangeLogsTable',
      'QUERY:giftCardStorefront',
      'QUERY:location',
      'QUERY:locationLaunchStatus',
      'QUERY:meetingSlots',
      'QUERY:memberIntroSlides',
      'QUERY:myHostPayouts',
      'QUERY:myMeeting',
      'QUERY:myMeetings',
      'QUERY:mySurveyResponse',
      'QUERY:myVenueHealth',
      'QUERY:officialStatuses',
      'QUERY:pexelsSearch',
      'QUERY:podChallenge',
      'QUERY:podChallengeCheckpointLinks',
      'QUERY:podChallengeNotifications',
      'QUERY:podChallengeScoreLog',
      'QUERY:podChallengeSetup',
      'QUERY:podChallenges',
      'QUERY:podSettlementPreview',
      'QUERY:podShopOrdering',
      'QUERY:potentialPodEarnings',
      'QUERY:previewCoupon',
      'QUERY:productCheckoutGst',
      'QUERY:productShippingQuote',
      'QUERY:publicFinanceSettings',
      'QUERY:publicSomethingForYou',
      'QUERY:smartIncentiveSettings',
      'QUERY:studioApps',
      'QUERY:studioSplash',
      'QUERY:suggestedTicketPrices',
      'QUERY:videoCaptions',
      'QUERY:videoCompressionJob',
      'MUTATION:answerPodChallengeQuiz',
      'MUTATION:buzzPodChallenge',
      'MUTATION:cancelMyAccountDeletionRequest',
      'MUTATION:cancelMyMeeting',
      'MUTATION:castPodChallengePoll',
      'MUTATION:castPodChallengeVote',
      'MUTATION:completePodSettlement',
      'MUTATION:controlPodChallengeBuzzer',
      'MUTATION:controlPodChallengeClock',
      'MUTATION:controlPodChallengeQuiz',
      'MUTATION:createPodChallenge',
      'MUTATION:generatePodBanners',
      'MUTATION:importRemoteImageToImagekit',
      'MUTATION:judgePodChallengeCompetitor',
      'MUTATION:moderatePodContent',
      'MUTATION:noteMyMailOptOutReason',
      'MUTATION:noteMyWhatsappOptOutReason',
      'MUTATION:pickPodChallengeRandom',
      'MUTATION:publishPodChallengeResult',
      'MUTATION:ratePodChallengeCompetitor',
      'MUTATION:reachPodChallengeCheckpoint',
      'MUTATION:recordPodChallengeScore',
      'MUTATION:removePodChallengeEntry',
      'MUTATION:requestMeeting',
      'MUTATION:rescheduleMyMeeting',
      'MUTATION:sendPodChallengeNotice',
      'MUTATION:setAllMyMailPreferences',
      'MUTATION:setAllMyWhatsappPreferences',
      'MUTATION:setMyMailPreference',
      'MUTATION:setMyMarketingConsent',
      'MUTATION:setMyWhatsappPreference',
      'MUTATION:setPodChallengeItem',
      'MUTATION:setPodChallengeRoster',
      'MUTATION:setPodChallengeRound',
      'MUTATION:setPodChallengeVoting',
      'MUTATION:startVideoCompression',
      'MUTATION:submitPaymentDeductionClaim',
      'MUTATION:submitPodChallengeEntry',
      'MUTATION:submitSurveyResponse',
      'MUTATION:subscribeLocationLaunch',
      'MUTATION:transitionPodChallenge',
      'MUTATION:updatePodChallengeSettings',
      'MUTATION:uploadImageToImagekit',
      'MUTATION:voidPodChallengeScore',
    ]),
  ],
  [
    'challenge',
    // The leaderboard lives in Engagement; categories in Pods.
    new Set([
      'QUERY:categories',
      'QUERY:leaderboard',
      'QUERY:leaderboardAdminStats',
      'QUERY:leaderboardPointsTable',
      'QUERY:leaderboardSettings',
      'MUTATION:updateLeaderboardSettings',
    ]),
  ],
  [
    'club-admins',
    // Studio Options: show or hide each Club Admin Studio option (a platform flag).
    new Set(['QUERY:studioOptionFlags', 'MUTATION:setStudioOptionFlag']),
  ],
  [
    'clubs',
    // Club settings and a club’s pods.
    new Set([
      'QUERY:appSettings',
      'QUERY:categories',
      'QUERY:podsTable',
      'MUTATION:updateAppSettings',
    ]),
  ],
  [
    'communications',
    // Picks a Marketing audience list, and the AI MJML writer. WhatsApp › AiSensy's dashboard shows
    // Marketing's AiSensy wallet, its number's tier and the per-message rates AiSensy billed (@duncit/whatsapp-groups);
    // reads only, the rates are still changed from Marketing.
    new Set([
      'QUERY:audienceLists',
      'QUERY:whatsappObservedRates',
      'QUERY:whatsappRates',
      'QUERY:whatsappWallet',
      'MUTATION:aiCreateOrUpdateMjml',
    ]),
  ],
  [
    'crm',
    // Chats tabs (Marketing), lead surveys (Onboarding), website page scraping (Website), the CRM app’s builds (Tech) and lookups.
    new Set([
      'QUERY:branding',
      // The CRM app's More › Follow Duncit row: Duncit's own social profiles (kept in Marketing › Profile Links).
      'QUERY:brandSocialLinks',
      'QUERY:categories',
      'QUERY:crmAppBuildSettings',
      'QUERY:crmAppDownload',
      'QUERY:crmWebsitePages',
      'QUERY:leadCampaignEvents',
      'QUERY:leadCampaignSummary',
      'QUERY:leadCampaigns',
      'QUERY:leadSurvey',
      'QUERY:socialChatHistory',
      'QUERY:socialChatHistoryThread',
      // The CRM app's More › AI usage: the person's own, and asking the admins for more (waits for a yes).
      'QUERY:myAiUsage',
      'MUTATION:requestMoreAiUsage',
      // CRM › Note Taker and a lead's Meetings tab (AI › Meeting Notetaker), on the portal and in the CRM app.
      // The resolvers keep each meeting to its owner's console and saving to a lead to CRM editors.
      'QUERY:notetakerAvailability',
      'QUERY:notetakerDeliveries',
      'QUERY:notetakerExport',
      'QUERY:notetakerMeeting',
      'QUERY:notetakerMeetingsTable',
      'QUERY:notetakerTranscript',
      'MUTATION:cancelNotetakerDelivery',
      'MUTATION:cancelNotetakerMeeting',
      'MUTATION:connectNotetakerCalendar',
      'MUTATION:deleteNotetakerMeeting',
      'MUTATION:disconnectNotetakerCalendar',
      'MUTATION:joinNotetakerNow',
      'MUTATION:openNotetakerRecording',
      'MUTATION:regenerateNotetakerNotes',
      'MUTATION:retryNotetakerDelivery',
      'MUTATION:retryNotetakerMeeting',
      'MUTATION:reviewNotetakerNotes',
      'MUTATION:scheduleNotetakerMeeting',
      'MUTATION:setNotetakerCalendarAutoJoin',
      'MUTATION:stopNotetakerMeeting',
      'MUTATION:syncNotetakerCalendar',
      'MUTATION:updateNotetakerNotes',
      // A lead's Verification tab: the matched account's verifications, masked (portal and CRM app).
      'QUERY:crmLeadVerifications',
      // A lead's External Surveys tab: verified duncit.com survey answers matched by the lead's emails (portal and CRM app).
      'QUERY:crmLeadExternalSurveys',
      // The AI Call dialog's model picker: the models Tech switched on.
      'QUERY:openAiModelOptions',
      // The CRM app's Nearby leads cities and lead images (the portal's pickers live in shared packages).
      'QUERY:locations',
      'MUTATION:getImagekitAuth',
      // A venue, host or community lead's Strategic Network tab (Onboarding), on the portal and in the CRM app.
      'QUERY:strategicContact',
      'QUERY:strategicEntity',
      'QUERY:strategicLeadNetwork',
      'QUERY:strategicMapNetwork',
      'QUERY:strategicResearchJob',
      'QUERY:strategicResearchJobs',
      'QUERY:strategicResultsTable',
      'QUERY:strategicScoreEvidence',
      'MUTATION:calculateStrategicCompatibility',
      'MUTATION:cancelStrategicResearch',
      'MUTATION:refreshStrategicResearch',
      'MUTATION:refreshStrategicRoute',
      'MUTATION:resolveStrategicLocation',
      'MUTATION:retryStrategicResearch',
      'MUTATION:syncStrategicCrm',
      // Every lead's Nearby tab (Onboarding › Strategic Onboarding), on the portal and in the CRM app.
      'QUERY:strategicNearbyAreaUsersTable',
      'QUERY:strategicNearbyCentres',
      'QUERY:strategicNearbyContact',
      'QUERY:strategicNearbyForLead',
      'QUERY:strategicNearbyMap',
      'QUERY:strategicNearbyMapPins',
      'QUERY:strategicNearbyMatchesTable',
      'QUERY:strategicNearbyShortlists',
      'MUTATION:deleteStrategicShortlist',
      'MUTATION:findStrategicNearby',
      'MUTATION:measureStrategicNearby',
      'MUTATION:readStrategicNearbyPdf',
      'MUTATION:refreshStrategicNearby',
      'MUTATION:saveStrategicNearbyShortlist',
      'MUTATION:crmDeleteWebsitePage',
      'MUTATION:crmFetchWebsitePageContent',
      'MUTATION:crmScrapeWebsitePages',
      'MUTATION:deleteLeadSurveyEntry',
      'MUTATION:generateLeadSurveyLink',
      'MUTATION:revokeLeadSurveyLink',
      'MUTATION:saveLeadSurveyResponse',
      'MUTATION:updateCrmAppBuildSettings',
    ]),
  ],
  [
    'ecomm-portal',
    // Store locations are filled with AI, and the console lists who signed up
    // for the newsletter on the store (the query lives with the website's).
    new Set([
      'MUTATION:aiFillLocationAreas',
      'QUERY:storeNewsletterSubscribersTable',
    ]),
  ],
  [
    'employee',
    // What an expense claim is capped at.
    new Set([
      'QUERY:publicFinanceSettings',
    ]),
  ],
  [
    'finance',
    // Backout refunds, payroll runs and expense claims are paid from Finance;
    // Settings › Slack alerts picks where each money event is posted on Slack.
    // Settings › GST & tax names the event categories a rate is set for.
    new Set([
      'QUERY:categories',
      'QUERY:backoutRefundRequest',
      'QUERY:backoutRefundRequests',
      'QUERY:backoutRefundRequestsTable',
      'QUERY:employeeExpenseSummary',
      'QUERY:employeeExpensesTable',
      'QUERY:hrPayrollLinesTable',
      'QUERY:hrPayrollRun',
      'QUERY:hrPayrollRunHistory',
      'QUERY:hrPayrollRunsTable',
      'QUERY:hrPayrollSettings',
      'QUERY:rentalSettings',
      'QUERY:slackAlertSettings',
      'MUTATION:processBackoutRefund',
      'MUTATION:returnHrPayrollRun',
      'MUTATION:sendSlackAlertTest',
      'MUTATION:reviewEmployeeExpense',
      'MUTATION:updateRentalSettings',
      'MUTATION:updateSlackAlertRoutes',
    ]),
  ],
  [
    'hosts',
    // A host’s deductions, venue-offer pricing and pods, and Studio Options.
    new Set([
      'QUERY:podsTable',
      'QUERY:studioOptionFlags',
      'MUTATION:setHostDeductions',
      'MUTATION:setHostPricingInclusion',
      'MUTATION:setStudioOptionFlag',
    ]),
  ],
  [
    'hr',
    // Leave requests are decided in HR.
    new Set([
      'MUTATION:decideLeaveRequest',
    ]),
  ],
  [
    'agents',
    // The Agents console (agents.duncit.com): the club WhatsApp automation at a glance and the
    // message log (read-only; changing a club stays with its admins in the Clubs console), and the
    // WhatsApp bots — OpenWA and AiSensy — built, tested, run and connected to numbers from here.
    new Set([
      'QUERY:clubWhatsappOverview',
      'QUERY:whatsappCommunicationsTable',
      'QUERY:automationFlows',
      'QUERY:automationFlow',
      'QUERY:automationOptions',
      'QUERY:automationRuns',
      'QUERY:automationRun',
      'QUERY:whatsappBotNumbers',
      'QUERY:aisensyNumbers',
      'QUERY:whatsappBotEventsTable',
      'QUERY:whatsappBotSessionsTable',
      'QUERY:whatsappBotMcpCallsTable',
      'QUERY:waAccounts',
      'QUERY:waEngines',
      'QUERY:waStatus',
      'QUERY:waQr',
      'MUTATION:saveAutomationFlow',
      'MUTATION:setAutomationFlowStatus',
      'MUTATION:deleteAutomationFlow',
      'MUTATION:duplicateAutomationFlow',
      'MUTATION:startAutomationTest',
      'MUTATION:resumeAutomationTest',
      'MUTATION:startAutomationRun',
      'MUTATION:cancelAutomationRun',
      'MUTATION:saveAisensyNumber',
      'MUTATION:removeAisensyNumber',
      'MUTATION:checkAisensyNumber',
      'MUTATION:setWhatsappBotNumbers',
      'MUTATION:pauseWhatsappBotChat',
      'MUTATION:releaseWhatsappBotChat',
      'MUTATION:waAddAccount',
      'MUTATION:waConnect',
      'MUTATION:waPairingCode',
      'MUTATION:waDisconnect',
      'MUTATION:waCancelLinking',
    ]),
  ],
  [
    'learning',
    // The Learning console (learning.duncit.com): staff-only Learnings, filed under Support; their
    // subtitles under Website. Each resolver still keeps a person to the portals they work in.
    new Set([
      // A video's comment thread (read, comment, reply, edit, like, share, delete your own; moderators remove).
      'QUERY:tutorialComments',
      'MUTATION:addTutorialComment',
      'MUTATION:editTutorialComment',
      'MUTATION:toggleTutorialCommentLike',
      'MUTATION:recordTutorialCommentShare',
      'MUTATION:deleteMyTutorialComment',
      'MUTATION:removeTutorialComment',
      'QUERY:staffLearningPortals',
      'QUERY:staffLearnings',
      'QUERY:staffLearningPlaylists',
      'QUERY:staffLearningLink',
      'QUERY:videoCaptions',
      'MUTATION:markTutorialWatched',
      'MUTATION:recordTutorialPlay',
      // The player's like, save, share and download of a video, and the subtitles its editor saves.
      'MUTATION:toggleTutorialLike',
      'MUTATION:toggleTutorialSave',
      'MUTATION:recordTutorialShare',
      'MUTATION:downloadTutorial',
      'MUTATION:saveVideoCaptions',
      // Ask AI, answered only from the subtitles of videos the person may watch (the ones they watched first).
      'MUTATION:askLearningAi',
      'QUERY:learningAiThread',
      'MUTATION:clearLearningAiThread',
      // Learning platform: a person's own progress and dashboard, the managers' reports, the colleagues
      // comparison, and the video library with its bulk actions (the player's heartbeat is not a tool).
      // A manual tick (setLearningCompleted) stays on the Support connector until a screen sends it.
      'QUERY:myLearningDashboard',
      'QUERY:learningUserReport',
      'QUERY:learningTeamOverview',
      'QUERY:learningColleagues',
      'QUERY:learningVideosTable',
      'QUERY:learningVideo',
      'MUTATION:setLearningVideosStatus',
      'MUTATION:reorderLearningPlaylist',
      // The upload screen: the same writes the Website portal's Apps > Learning videos page makes
      // (it publishes and unpublishes through setLearningVideosStatus).
      'MUTATION:createTutorial',
      'MUTATION:updateTutorial',
      'MUTATION:deleteTutorial',
    ]),
  ],
  [
    'intel',
    // Duncit Intel (intel.duncit.com): its whole module is filed under AI.
    new Set([
      // The chat's model picker (provider, model, effort); filed under AI.
      'QUERY:aiChatModelProviders',
      'QUERY:intelApproval',
      'QUERY:intelApprovals',
      'QUERY:intelAudit',
      'QUERY:intelBootstrap',
      'QUERY:intelConnectors',
      'QUERY:intelConversation',
      'QUERY:intelConversationCounts',
      'QUERY:intelConversations',
      'QUERY:intelDatabaseCollectionsTable',
      'QUERY:intelDatabaseIndexes',
      'QUERY:intelDatabaseInfo',
      'QUERY:intelEntryOptions',
      'QUERY:intelGithubBranches',
      'QUERY:intelGithubRepos',
      'QUERY:intelGmailAccounts',
      'QUERY:intelHealth',
      'QUERY:intelIndexDocuments',
      'QUERY:intelIndexStats',
      'QUERY:intelMedia',
      'QUERY:intelMediaFile',
      'QUERY:intelMediaFolders',
      'QUERY:intelMessages',
      'QUERY:intelMongoCollections',
      'QUERY:intelSettings',
      'QUERY:intelSlackChannels',
      'QUERY:intelSyncProgress',
      'QUERY:intelSyncRuns',
      'QUERY:intelUsage',
      // What Settings offers as models: the ones Tech switched on.
      'QUERY:openAiModelOptions',
      'MUTATION:intelArchiveMedia',
      'MUTATION:intelCreateConnector',
      'MUTATION:intelCreateFolder',
      'MUTATION:intelDeleteConnector',
      'MUTATION:intelDeleteConversation',
      'MUTATION:intelDisconnectGmail',
      'MUTATION:intelDiscoverTools',
      'MUTATION:intelGmailConnectUrl',
      'MUTATION:intelPurgeMedia',
      'MUTATION:intelRebuildIndex',
      'MUTATION:intelReindexMedia',
      'MUTATION:intelRestoreMedia',
      'MUTATION:intelSend',
      'MUTATION:intelSessionStart',
      'MUTATION:intelSetConnectorEnabled',
      'MUTATION:intelSetConnectorPaused',
      'MUTATION:intelSetToolClass',
      'MUTATION:intelStop',
      'MUTATION:intelSyncConnector',
      'MUTATION:intelTestConnector',
      'MUTATION:intelTrashMedia',
      'MUTATION:intelUpdateConnector',
      'MUTATION:intelUpdateConversation',
      'MUTATION:intelUpdateMedia',
      'MUTATION:intelUpdateSettings',
    ]),
  ],
  [
    'legal',
    // Content reports and blocks are handled in Legal.
    new Set([
      'QUERY:contentReportsTable',
      'QUERY:reportCategoriesTable',
      'QUERY:userBlocksTable',
      'MUTATION:createReportCategory',
      'MUTATION:deleteReportCategory',
      'MUTATION:markReportedContentOk',
      'MUTATION:sendContentReportMail',
      'MUTATION:takeDownReportedContent',
      'MUTATION:updateContentReportStatus',
      'MUTATION:updateReportCategory',
    ]),
  ],
  [
    'logs',
    // The WhatsApp log names the audience list a campaign went to.
    new Set([
      'QUERY:audienceLists',
    ]),
  ],
  [
    'loyalty',
    // Smart Incentive reads pods and the currency settings.
    new Set([
      'QUERY:pod',
      'QUERY:podsTable',
      'QUERY:publicFinanceSettings',
    ]),
  ],
  [
    'marketing',
    // Campaigns › Consent looks up and records a yes to marketing, which Communications' module keeps.
    new Set(['MUTATION:recordAddressConsent', 'QUERY:addressConsent']),
  ],
  [
    'mcp',
    // Names the person behind a call.
    new Set([
      'QUERY:publicUsersByIds',
    ]),
  ],
  [
    'onboarding',
    // Onboarding approves, edits and prices venues, brands, hosts and club admins.
    new Set([
      'QUERY:adminVenueSlots',
      'QUERY:clubAdminMatchingClubs',
      'QUERY:clubAdminProfilesTable',
      'QUERY:defaultClubAdminCommissionPct',
      'QUERY:defaultHostCommissionPct',
      'QUERY:defaultOwnVenueCommissionPct',
      'QUERY:defaultProductCommissionPct',
      'QUERY:defaultVenueCommissionPct',
      'QUERY:ecommBrands',
      'QUERY:ecommBrandsTable',
      'QUERY:me',
      'QUERY:pods',
      'QUERY:podsTable',
      'QUERY:surveyById',
      'QUERY:surveys',
      'QUERY:surveysTable',
      'QUERY:userAccountHealth',
      'QUERY:userSurveyResponses',
      'QUERY:users',
      'QUERY:venue',
      'QUERY:venueHealth',
      'QUERY:venueRegistrationConfig',
      'QUERY:venues',
      'QUERY:venuesTable',
      // Verification › Settings (the one KYC vendor, the daily caps) and Verification › Logs.
      'QUERY:verificationLogsTable',
      'QUERY:verificationSettings',
      'MUTATION:updateVerificationSettings',
      'MUTATION:adjustHealth',
      'MUTATION:adminCreateVenue',
      'MUTATION:adminCreateVenueSlots',
      'MUTATION:adminDeleteVenueSlot',
      'MUTATION:adminUpdateEcommBrand',
      'MUTATION:adminUpdateVenue',
      'MUTATION:adminUpdateVenueSlot',
      'MUTATION:approveClubAdminProfile',
      'MUTATION:approveEcommBrand',
      'MUTATION:approveVenue',
      'MUTATION:assignClubAdminClubs',
      'MUTATION:createSurvey',
      'MUTATION:deleteSurvey',
      'MUTATION:rejectClubAdminProfile',
      'MUTATION:rejectEcommBrand',
      'MUTATION:rejectVenue',
      'MUTATION:setBrandCommission',
      'MUTATION:setClubAdminCommission',
      'MUTATION:setClubAdminProfileActive',
      'MUTATION:setEcommBrandActive',
      'MUTATION:setHostDeductions',
      'MUTATION:setVenueActive',
      'MUTATION:setVenueCancellationTrigger',
      'MUTATION:setVenueDeductions',
      'MUTATION:setVenueHostRequestLimit',
      'MUTATION:updateClubAdminProfile',
      'MUTATION:updateSurvey',
    ]),
  ],
  [
    'partners',
    // A partner’s own wallet, earnings, ads, health and the lookups their screens read;
    // the AI connection page: their studio connectors, and its how-to videos with captions.
    new Set([
      'QUERY:adPricing',
      'QUERY:commissionGstTerms',
      'QUERY:hostInsights',
      'QUERY:locations',
      'QUERY:me',
      'QUERY:myAccountHealth',
      'QUERY:myHostEarningsSummary',
      'QUERY:myHostPayouts',
      'QUERY:myPartnerMcpConnectors',
      'QUERY:myPayoutAccounts',
      'QUERY:myVenueEarningsSummary',
      'QUERY:myVenuePayouts',
      'QUERY:myWallet',
      'QUERY:myWalletTransactions',
      'QUERY:myWithdrawals',
      'QUERY:policyBySlug',
      'QUERY:publicAppSettings',
      'QUERY:publicFinanceSettings',
      'QUERY:publicPartnerFaqs',
      'QUERY:publicPolicies',
      'QUERY:publicUsersByIds',
      'QUERY:tutorials',
      'QUERY:videoCaptions',
      'MUTATION:downloadTutorial',
      'MUTATION:markTutorialWatched',
      'MUTATION:moderateProductContent',
      'MUTATION:recordTutorialPlay',
      'MUTATION:recordTutorialShare',
      'MUTATION:requestWithdrawal',
      'MUTATION:setMyPayoutCycle',
      'MUTATION:submitAdRequest',
      'MUTATION:submitContactForm',
    ]),
  ],
  [
    'pods',
    // Pod settings, settlement and the people, places and products a pod names.
    new Set([
      'QUERY:appSettings',
      'QUERY:club',
      'QUERY:clubs',
      'QUERY:hostByUser',
      'QUERY:hosts',
      'QUERY:inventoryProducts',
      'QUERY:locations',
      'QUERY:podSettlementPreview',
      'QUERY:publicFinanceSettings',
      'QUERY:users',
      'QUERY:venue',
      'QUERY:venues',
      'MUTATION:completePodSettlement',
      'MUTATION:updateAppSettings',
    ]),
  ],
  [
    'products',
    // Brand change and warehouse requests, the pod shop slider, lookups and Studio Options.
    new Set([
      'QUERY:branding',
      'QUERY:categories',
      'QUERY:myEcommChangeRequests',
      'QUERY:studioOptionFlags',
      'QUERY:warehouseApprovalRequests',
      'MUTATION:aiDescribeInventoryProduct',
      'MUTATION:approveWarehouseRequest',
      'MUTATION:denyWarehouseRequest',
      'MUTATION:setStudioOptionFlag',
      'MUTATION:submitEcommChangeRequest',
      'MUTATION:updatePodShopSlider',
    ]),
  ],
  [
    'regional-club-admin',
    // The currency and money settings.
    new Set([
      'QUERY:publicFinanceSettings',
    ]),
  ],
  [
    'support',
    // Problem reports, bouncer calls, the mail automation Support works from, and
    // Slack alerts: which Slack channel each Support queue is posted to.
    // Learnings names the duncit.com/apps pages a Learning is listed on from Tech's store apps.
    new Set([
      'QUERY:bouncerCallbackRequest',
      'QUERY:bouncerCallbackRequests',
      'QUERY:bouncerFeedback',
      'QUERY:bouncerSosAlert',
      'QUERY:bouncerSosAlerts',
      'QUERY:categories',
      'QUERY:mailAutomationAccounts',
      'QUERY:mailAutomationPreview',
      'QUERY:mailAutomationThreads',
      'QUERY:reportProblemConfig',
      'QUERY:reportedProblem',
      'QUERY:reportedProblemsTable',
      'QUERY:slackAlertSettings',
      'QUERY:studioApps',
      'MUTATION:acknowledgeBouncerSos',
      'MUTATION:closeBouncerCallback',
      'MUTATION:markBouncerCallbackContacted',
      'MUTATION:resolveBouncerSos',
      'MUTATION:setFeedbackReportStatus',
      'MUTATION:sendSlackAlertTest',
      'MUTATION:updateMailAutomationRule',
      'MUTATION:updateReportProblemConfig',
      'MUTATION:updateSlackAlertRoutes',
    ]),
  ],
  [
    'tech',
    // Environment > OpenAI > Models and account deletion.
    new Set([
      // The chat's model picker (provider, model, effort); filed under AI.
      'QUERY:aiChatModelProviders',
      // Speech Intelligence's own screens; its transcripts are filed under AI.
      'MUTATION:analyzeConversation',
      'MUTATION:cancelTranscription',
      'MUTATION:deleteTranscript',
      'MUTATION:retryTranscription',
      'MUTATION:transcribeAudio',
      'MUTATION:transcribeVideo',
      'MUTATION:updateTranscript',
      'QUERY:exportTranscript',
      'QUERY:getTranscript',
      'QUERY:listTranscriptionJobs',
      'QUERY:speechAvailability',
      'QUERY:speechUsage',
      'QUERY:accountDeletionRequest',
      'QUERY:accountDeletionRequestsTable',
      'QUERY:accountDeletionSettings',
      // App Web Simulator › Access Management and the vault: who to give access to.
      'QUERY:coworkers',
      'QUERY:publicRoles',
      'QUERY:openAiModelCatalog',
      'QUERY:openAiModelOptions',
      'QUERY:openAiModelsTable',
      'MUTATION:purgeAccountCompletely',
      'MUTATION:purgeAccountTrace',
      'MUTATION:rejectAccountDeletionRequest',
      'MUTATION:setOpenAiDefaultModel',
      'MUTATION:setOpenAiModelEffort',
      'MUTATION:setOpenAiModelEnabled',
      'MUTATION:syncOpenAiModels',
      'MUTATION:updateAccountDeletionSettings',
      'MUTATION:updateOpenAiModelLimits',
    ]),
  ],
  [
    'venues',
    // Studio Options: show or hide each Venue Studio option (a platform flag), and
    // Plan requests › Slack alerts: which Slack channel a new plan request is posted to.
    new Set([
      'QUERY:slackAlertSettings',
      'QUERY:studioOptionFlags',
      'MUTATION:sendSlackAlertTest',
      'MUTATION:setStudioOptionFlag',
      'MUTATION:updateSlackAlertRoutes',
    ]),
  ],
  [
    'website-app',
    // Job applications; Apps › Learning videos writes Support's Learnings listed on an app's page,
    // and names the apps from Tech's store apps.
    new Set([
      'QUERY:jobApplications',
      'QUERY:jobApplicationsTable',
      'QUERY:studioApps',
      'QUERY:tutorialTopics',
      'QUERY:tutorialsTable',
      'MUTATION:createTutorial',
      'MUTATION:deleteTutorial',
      'MUTATION:setTutorialStatus',
      'MUTATION:updateJobApplicationStatus',
      'MUTATION:updateTutorial',
    ]),
  ],
]);

/**
 * Why paying is never an MCP tool on any connector: the denylist refuses every
 * operation filed under this reason, so a staff connector (Finance, Loyalty,
 * Admin) cannot reach a checkout the member app keeps for the person.
 */
export const PAYMENT_SHEET_REASON = 'paying happens in the app’s own payment sheet';

/**
 * What the member apps send that their connector is not lent, with why: an
 * agent must not do it, or it is the app's own plumbing and would only fill the
 * list. Read by portal-parity.unit.test.ts beside the operations themselves.
 */
export const APP_PERSON_ONLY: ReadonlyMap<string, string> = new Map(
  (
    [
      [
        PAYMENT_SHEET_REASON,
        [
          'MUTATION:createRazorpayGiftCardOrder',
          'MUTATION:createRazorpayOrder',
          'MUTATION:createRazorpayProductOrder',
          'MUTATION:dummyCheckout',
          'MUTATION:dummyGiftCardCheckout',
          'MUTATION:dummyProductCheckout',
          'MUTATION:reportPaymentFailure',
          'MUTATION:verifyRazorpayPayment',
        ],
      ],
      ['a gift card’s code is the card’s value', ['MUTATION:redeemGiftCard', 'MUTATION:redeemPhysicalGiftCard', 'QUERY:giftCardByCode']],
      [
        'identity documents are the person’s to send',
        [
          'MUTATION:submitAadhaarVerification',
          'MUTATION:submitAddressVerification',
          'MUTATION:submitPanVerification',
          'MUTATION:submitVerification',
        ],
      ],
      [
        'a ₹1 bank check costs money and proves the person’s own account, so they start it in the app',
        ['MUTATION:refreshBankVerification', 'MUTATION:submitBankVerification'],
      ],
      [
        'an Aadhaar OTP goes to the person’s own Aadhaar-linked phone, so only they can ask for and type it',
        ['MUTATION:requestAadhaarOtp', 'MUTATION:verifyAadhaarOtp'],
      ],
      [
        'a phone or WhatsApp code goes to the person’s own number, so only they can ask for and type it',
        ['MUTATION:confirmMyNumberVerificationOtp', 'MUTATION:requestMyNumberVerificationOtp'],
      ],
      ['leaving Duncit is asked for in the app', ['MUTATION:submitAccountDeletionRequest']],
      ['asking the admins for more AI usage is the person’s own choice', ['MUTATION:requestMoreAiUsage']],
      [
        'the assistant’s own chat with the member',
        [
          'MUTATION:deleteAskDuncitConversation',
          'MUTATION:forgetAskDuncitFact',
          'MUTATION:handOverAskDuncitConversation',
          'MUTATION:rateAskDuncitMessage',
          'MUTATION:rollbackAskDuncitAction',
          'MUTATION:sendAskDuncitMessage',
          'MUTATION:stopAskDuncitMessage',
          'QUERY:askDuncitBootstrap',
          'QUERY:askDuncitConversations',
          'QUERY:askDuncitMemory',
          'QUERY:askDuncitMessage',
          'QUERY:askDuncitMessages',
        ],
      ],
      [
        'reported by the app as it is used',
        [
          'MUTATION:dismissAppPopup',
          'MUTATION:recordActivePing',
          'MUTATION:recordAppEvents',
          'MUTATION:recordOfficialStatusView',
          'MUTATION:recordShortLinkJourney',
        ],
      ],
      [
        'what the app itself runs on',
        [
          'MUTATION:getImagekitAuth',
          'QUERY:activeAds',
          'QUERY:activeAppPopup',
          'QUERY:aiMonitoringConfig',
          'QUERY:appVersionInfo',
          'QUERY:brandSocialLinks',
          'QUERY:branding',
          'QUERY:occasionLive',
          'QUERY:onboardingIntro',
          'QUERY:publicClientConfig',
          'QUERY:publicFeatureFlags',
          'QUERY:publicLocales',
          'QUERY:publicRoles',
          'QUERY:publicTranslations',
          'QUERY:uploadSettings',
        ],
      ],
    ] as const
  ).flatMap(([reason, operations]) => operations.map((operation) => [operation, reason] as const))
);

/** The extra connectors a tool is listed on, besides those serving its categories. */
export function alsoOnFor(fieldName: string, kind: 'QUERY' | 'MUTATION'): string[] | undefined {
  const key = `${kind}:${fieldName}`;
  const connectors = [...CONNECTOR_SHARED_FIELDS].filter(([, fields]) => fields.has(key)).map(([connector]) => connector);
  return connectors.length > 0 ? connectors : undefined;
}
