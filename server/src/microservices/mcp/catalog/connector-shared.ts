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
 * tool to the whole category would list it there too. `CONSOLE_SHARED_FIELDS`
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
    // User, location and Something For You pages read and write other consoles’ modules.
    new Set([
      'QUERY:coinTransactionsTable',
      'QUERY:contactSubmissions',
      'QUERY:dashboardTotals',
      'QUERY:me',
      'QUERY:paymentsTable',
      'QUERY:somethingForYouItems',
      'QUERY:userActivityYear',
      'QUERY:userClickstream',
      'QUERY:userFinanceSummary',
      'QUERY:userProductOrdersTable',
      'QUERY:userRefundsTable',
      'QUERY:userSurveyResponses',
      'MUTATION:aiFillLocationAreas',
      'MUTATION:createSomethingForYouItem',
      'MUTATION:deleteSomethingForYouItem',
      'MUTATION:deleteUserActivityDay',
      'MUTATION:deleteUserActivityYear',
      'MUTATION:updateMyProfile',
      'MUTATION:updateSomethingForYouItem',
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
    // Picks a Marketing audience list, and the AI MJML writer.
    new Set([
      'QUERY:audienceLists',
      'MUTATION:aiCreateOrUpdateMjml',
    ]),
  ],
  [
    'crm',
    // Lead surveys (Onboarding), website page scraping (Website), the CRM app’s builds (Tech) and lookups.
    new Set([
      'QUERY:branding',
      'QUERY:categories',
      'QUERY:crmAppBuildSettings',
      'QUERY:crmAppDownload',
      'QUERY:crmWebsitePages',
      'QUERY:leadSurvey',
      // The CRM app's Nearby leads cities and lead images (the portal's pickers live in shared packages).
      'QUERY:locations',
      'MUTATION:getImagekitAuth',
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
    // Store locations are filled with AI.
    new Set([
      'MUTATION:aiFillLocationAreas',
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
    // Backout refunds, payroll runs and expense claims are paid from Finance.
    new Set([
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
      'MUTATION:processBackoutRefund',
      'MUTATION:returnHrPayrollRun',
      'MUTATION:reviewEmployeeExpense',
      'MUTATION:updateRentalSettings',
    ]),
  ],
  [
    'hosts',
    // A host’s deductions and pods.
    new Set([
      'QUERY:podsTable',
      'MUTATION:setHostDeductions',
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
    'intel',
    // Duncit Intel (intel.duncit.com): its whole module is filed under AI.
    new Set([
      'QUERY:intelApproval',
      'QUERY:intelApprovals',
      'QUERY:intelAudit',
      'QUERY:intelBootstrap',
      'QUERY:intelConnectors',
      'QUERY:intelConversation',
      'QUERY:intelConversationCounts',
      'QUERY:intelConversations',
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
      'QUERY:intelSyncRuns',
      'QUERY:intelUsage',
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
      'MUTATION:deleteClubAdminProfile',
      'MUTATION:deleteEcommBrand',
      'MUTATION:deleteSurvey',
      'MUTATION:deleteVenue',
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
    // A partner’s own wallet, earnings, ads, health and the lookups their screens read.
    new Set([
      'QUERY:adPricing',
      'QUERY:hostInsights',
      'QUERY:locations',
      'QUERY:me',
      'QUERY:myAccountHealth',
      'QUERY:myHostEarningsSummary',
      'QUERY:myVenueEarningsSummary',
      'QUERY:myVenuePayouts',
      'QUERY:myWallet',
      'QUERY:myWalletTransactions',
      'QUERY:myWithdrawals',
      'QUERY:policyBySlug',
      'QUERY:publicAppSettings',
      'QUERY:publicPartnerFaqs',
      'QUERY:publicPolicies',
      'QUERY:publicUsersByIds',
      'MUTATION:moderateProductContent',
      'MUTATION:requestWithdrawal',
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
    // Brand change and warehouse requests, the pod shop slider and lookups.
    new Set([
      'QUERY:branding',
      'QUERY:categories',
      'QUERY:myEcommChangeRequests',
      'QUERY:warehouseApprovalRequests',
      'MUTATION:aiDescribeInventoryProduct',
      'MUTATION:approveWarehouseRequest',
      'MUTATION:denyWarehouseRequest',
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
    // Problem reports, bouncer calls and the mail automation Support works from.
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
      'QUERY:reportProblemSlackSettings',
      'QUERY:reportedProblem',
      'QUERY:reportedProblemsTable',
      'MUTATION:acknowledgeBouncerSos',
      'MUTATION:closeBouncerCallback',
      'MUTATION:markBouncerCallbackContacted',
      'MUTATION:resolveBouncerSos',
      'MUTATION:setFeedbackReportStatus',
      'MUTATION:updateMailAutomationRule',
      'MUTATION:updateReportProblemConfig',
      'MUTATION:updateReportProblemSlack',
    ]),
  ],
  [
    'tech',
    // Environment > OpenAI > Models, account deletion and Google Analytics sites.
    new Set([
      'QUERY:accountDeletionRequest',
      'QUERY:accountDeletionRequestsTable',
      'QUERY:accountDeletionSettings',
      'QUERY:googleAnalyticsSites',
      'QUERY:openAiModelCatalog',
      'QUERY:openAiModelsTable',
      'MUTATION:deleteGoogleAnalyticsSite',
      'MUTATION:purgeAccountCompletely',
      'MUTATION:purgeAccountTrace',
      'MUTATION:rejectAccountDeletionRequest',
      'MUTATION:saveGoogleAnalyticsSite',
      'MUTATION:setOpenAiDefaultModel',
      'MUTATION:setOpenAiModelEffort',
      'MUTATION:setOpenAiModelEnabled',
      'MUTATION:syncOpenAiModels',
      'MUTATION:updateAccountDeletionSettings',
      'MUTATION:updateOpenAiModelLimits',
    ]),
  ],
  [
    'website-app',
    // Job applications.
    new Set([
      'QUERY:jobApplications',
      'QUERY:jobApplicationsTable',
      'MUTATION:updateJobApplicationStatus',
    ]),
  ],
]);

/** The extra connectors a tool is listed on, besides those serving its categories. */
export function alsoOnFor(fieldName: string, kind: 'QUERY' | 'MUTATION'): string[] | undefined {
  const key = `${kind}:${fieldName}`;
  const connectors = [...CONNECTOR_SHARED_FIELDS].filter(([, fields]) => fields.has(key)).map(([connector]) => connector);
  return connectors.length > 0 ? connectors : undefined;
}
