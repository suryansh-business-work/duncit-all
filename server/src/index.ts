import 'dotenv/config';
// Before ANY model compiles — a global plugin only reaches models compiled after it.
import './modules/platform/tableChangeLog/tableChangeLog.register';
import './modules/platform/auditFields/auditFields.register';
import './services/search/search.register';
import './otel'; // OTLP log export to SignOz (gated on OTEL_EXPORTER_OTLP_ENDPOINT)
import { logs, ingestRemoteLog } from './observability/log';
import {
  identityFromRequest,
  requestIdentityMiddleware,
} from './observability/requestIdentity';
import { buildStatusProbeRouter } from './observability/statusProbe';
import { buildUploadRouter } from './routes/upload.router';
import { startStatusScheduler } from './observability/statusScheduler';
import { startPodDraftCleanupScheduler } from '@modules/pods/pod-draft/pod-draft.cleanup';
import { startRentalScheduler } from '@modules/venues/venueRental/rentalPayout.service';
import { startAutoPodSweepScheduler } from '@modules/pods/autoPod/autoPod.recovery';
import { startPodAutoCancelScheduler } from '@modules/pods/pod/pod.autoCancel';
import { startMinPaidGuestsScheduler } from '@modules/pods/pod/pod.minPaidGuests';
import { startHostPerformanceScheduler } from '@modules/clubs/clubAdmin/hosts/hostPerformance.job';
import { startCancellationRefundScheduler } from '@modules/pods/pod/pod.cancelMoney';
import { startRefundHoldReleaseScheduler } from '@modules/pods/pod/pod.refundHold';
import { startBackoutRefundReminders } from '@modules/pods/podMember/backoutRefundDue';
import { startSlotRequestExpiryScheduler } from '@modules/venues/venueSlot/venueSlot.expiry';
import { startHostVenueExpiryScheduler } from '@modules/venues/hostVenue/hostVenue.expiry';
import { startVenueRequestPushScheduler } from '@modules/venues/venueOffer/venueRequestPush';
import { startCoinExpiryScheduler } from '@modules/finance/coin/coin.expiry';
import { startTelemetryCleanupScheduler } from './observability/telemetryScheduler';
import { seedRateLimitDefaults } from '@modules/platform/rateLimit/rateLimit.seed';
import { startRateLimitCleanupScheduler } from '@modules/platform/rateLimit/rateLimit.scheduler';
import { startRateLimitFlush } from '@modules/platform/rateLimit/rateLimit.enforcer';
import { rateLimitMiddleware, rateLimitPlugin } from '@modules/platform/rateLimit/rateLimit.guard';
import { aiLimitPlugin } from '@modules/ai/aiLimits/aiLimits.plugin';
import { graphqlMonitorPlugin } from '@modules/platform/graphqlMonitor/graphqlMonitor.plugin';
import { onlyLooksPlugin } from '@services/financeDb/financeDb.look';
import { startGraphqlMonitorFlusher } from '@modules/platform/graphqlMonitor/graphqlMonitor.flusher';
import { startMailAutomationScheduler } from '@modules/platform/mailAutomation/mailAutomation.poller';
import { startEmailWarmupScheduler } from '@modules/platform/emailWarmup/warmup.engine';
import { startSocialAccountsScheduler } from '@modules/crm/marketing/social/social.scheduler';
import { startSocialAutomationScheduler } from '@modules/crm/marketing/social/social.automation.scheduler';
import { startSocialFollowersScheduler } from '@modules/crm/marketing/social/followers/follower.scheduler';
import { startMetaAdsScheduler } from '@modules/crm/marketing/social/metaAds/metaAds.sync';
import { startMarketingAgentScheduler } from '@modules/crm/marketing/agents/agent.scheduler';
import { startCompetitorScheduler } from '@modules/crm/marketing/competitors/competitor.scheduler';
import { startPodPromoScheduler } from '@modules/crm/marketing/podPromo/podPromo.planner';
import { startShortLinkRetentionScheduler } from '@modules/crm/marketing/shortLink.retention';
import { startAnalyticsRetentionScheduler } from '@modules/platform/analytics/analytics.retention';
import { startClickstreamScheduler } from '@modules/platform/analytics/clickstream/scheduler/clickstreamScheduler.service';
import { startContactInviteRetentionScheduler } from '@modules/access/contacts/contacts.retention';
import { startUploadSessionSweeper } from '@modules/platform/uploadedFile/uploadSession.service';
import { startMcpDownloadSweeper } from '@microservices/mcp/tools/uploads/download-file.store';
import { startPaymentReconciler } from '@modules/finance/payment/payment.reconciler';
import { startFailedPaymentRefundPoller } from '@modules/finance/failedPayment/failedPayment.refundPoller';
import { startRazorpayWebhookReplay } from '@modules/finance/failedPayment/failedPayment.webhookReplay';
import { startGatewayRefundSweep } from '@modules/finance/payment/payment.gatewayRefund';
import { buildRazorpayWebhookRouter } from '@modules/finance/failedPayment/failedPayment.webhook';
import { startVenueFoodReconciler } from '@modules/venues/venueFood/venueFoodOrder.payment';
import { startVenuePosSweep } from '@modules/venues/venuePos/venuePosPayment.sweep';
import { startStrategicScheduler } from '@modules/crm/strategic/strategic.scheduler';
import { startStrategicMapScheduler } from '@modules/crm/strategicMap/strategicMap.scheduler';
import { startVenuePlanSweep } from '@modules/venues/venuePlan/venuePlan.payment';
import { startStoreScheduler } from '@modules/commerce/store/store.scheduler';
import { startRedressScheduler } from '@services/redress/redress.scheduler';
import { startProductCartReminderScheduler } from '@modules/commerce/productCart/productCart.scheduler';
import { startCatalogDeletionScheduler } from '@modules/commerce/catalogDeletion/catalogDeletion.scheduler';
import { startPodShopRefundScheduler } from '@modules/commerce/productOrder/productOrder.refundSweep';
import { startShiprocketScheduler } from '@modules/commerce/shiprocket/shiprocket.scheduler';
import { whatsappAdminService } from '@modules/platform/whatsapp/whatsapp.admin';
import { startWhatsappScheduler } from '@modules/platform/whatsapp/whatsapp.scheduler';
import { startMeetingReminderScheduler } from '@modules/survey/meeting.reminder';
import { startOnboardingDeliveryScheduler } from '@modules/survey/integration/onboardingDelivery';
import { startCheckoutNudgeScheduler } from '@modules/finance/payment/payment.checkoutNudge';
import { startCoinExpiryReminderScheduler } from '@modules/finance/coin/coin.expiryReminder';
import { startCommissionOfferScheduler } from '@modules/engagement/commissionOffer/commissionOffer.notify';
import { startEmployeeTargetReminderScheduler } from '@modules/targets/employeeTarget/employeeTarget.reminder';
import { startEngagementRefreshScheduler } from '@modules/engagement/partnerEngagement/partnerEngagement.refresh';
import { startPayrollScheduler } from '@modules/hr/payroll/payroll.scheduler';
import { startPayoutSweep } from '@modules/finance/payout/payout.sweep';
import { startHrExitSweepScheduler } from '@modules/hr/employee/employee.exitSweep';
import { startDbBackupScheduler } from '@modules/platform/dbBackup/dbBackup.scheduler';
import { startPostgresBackupScheduler } from '@modules/platform/postgresAdmin/postgresAdmin.scheduler';
import { startAppStoreReleaseScheduler } from '@modules/platform/appBuild/appStoreRelease.scheduler';
import { startStoreReleaseScheduler } from '@modules/platform/appBuild/storeRelease.scheduler';
import { startBuildRetentionScheduler } from '@modules/platform/appBuild/appBuild.retention.scheduler';
import { startNotetakerScheduler } from '@modules/ai/notetaker/notetaker.scheduler';
import { startReelRenderWatchdog } from '@modules/ai/reel/reel.export.cloud';
import { RECORDING_PATH } from '@modules/ai/notetaker/notetaker.recording';
import { buildNotetakerRecordingRouter } from '@modules/ai/notetaker/notetaker.recording.router';
import { startAppInsightsScheduler } from '@modules/platform/analytics/appInsights/appInsights.scheduler';
import { startE2eRunScheduler } from '@modules/platform/e2eRun/e2eRun.scheduler';
import { startUnitTestRunSweeper } from '@modules/platform/unitTestRun/unitTestRun.sweep';
import { startAnalyticsMailScheduler } from '@modules/platform/analytics/mail/analyticsMail.scheduler';
import { startAnalyticsAlertScheduler } from '@modules/platform/analytics/alerts/analyticsAlert.scheduler';
import { startStressTestSampler } from '@modules/platform/stressTest/stressTest.sampler';
import { startServerHistorySampler } from '@modules/platform/tech/tech.history.sampler';
import { serverPulseMiddleware, startServerPulse } from './observability/serverPulse';
import { startAccountDeletionScheduler } from '@modules/access/accountDeletion/accountDeletion.scheduler';
import { startAccountLockRefresh } from '@modules/access/accountDeletion/accountDeletion.lock';
import { startSessionSealRefresh } from '@modules/access/auth/session-seal';
import { startPolicyVersionRefresh } from '@modules/portals/portalSecurity/portalSecurity.policy';
import { buildDbBackupRouter } from '@modules/platform/dbBackup/dbBackup.router';
import { POSTGRES_BACKUPS_PATH, buildPostgresBackupRouter } from '@modules/platform/postgresAdmin/postgresAdmin.router';
import { buildTicketRouter } from '@modules/pods/ticket/ticket.router';
import { buildAgreementRouter } from '@modules/venues/venueOffer/venueOffer.agreement.document';
import { buildEmailAssetsRouter } from '@services/email/emailAssets.router';
import { EMAIL_ASSETS_PATH } from '@services/email/catalogue/icons';
import { buildGmailOAuthRouter } from '@modules/platform/mailAutomation/mailAutomation.router';
import { buildAutomationRouter } from '@modules/ai/automation/automation.router';
import { startAutomationScheduler } from '@modules/ai/automation/automation.scheduler';
import { startOutreachScheduler } from '@modules/crm/marketing/outreach/outreach.runner';
import { startAudienceListScheduler } from '@modules/crm/marketing/audienceList.scheduler';
import { startWaLeadSchedulers } from '@modules/crm/whatsapp/whatsapp.broadcast';
import { startOpenWaSchedulers } from '@modules/platform/openwa/openwa.schedulers';
import { buildOpenWaRouter } from '@modules/platform/openwa/openwa.webhook.router';
import { startClubWaDispatcher } from '@modules/clubs/clubWhatsapp/clubWa.scheduler';
import { buildReelRouter } from '@modules/ai/reel/reel.router';
import { buildVideoGenRouter } from '@modules/ai/videoGen/watch.router';
import { seedVideoProfiles } from '@modules/ai/videoGen/profile.seed';
import { startVideoGenRetention } from '@modules/ai/videoGen/retention';
import { buildSocialOAuthRouter } from '@modules/crm/marketing/social/social.router';
import { buildAppleRelayRouter } from '@modules/access/auth/apple.relay';
import { buildTruecallerCallbackRouter } from '@modules/access/auth-truecaller/truecaller.web';
import { graphqlErrorLevel } from './observability/graphqlErrorLevel';
import { buildHealth } from './observability/health';
import { readinessHandler } from './observability/readiness';
import { registerProcessHandlers } from './observability/processHandlers';
import { restErrorHandler } from './observability/errorMiddleware';
import { buildRuntimeHealthRouter } from '@modules/platform/runtimeHealth/runtimeHealth.router';
import { LANDING_HTML } from './observability/landing';
import http from 'node:http';
import cors from 'cors';
import express from 'express';
import { ApolloServer } from '@apollo/server';
import type { ApolloServerPlugin } from '@apollo/server';
import { unwrapResolverError } from '@apollo/server/errors';
import { depthLimitRule, MAX_QUERY_DEPTH } from '@utils/graphqlDepthLimit';
import { startSchedulerLease } from '@utils/schedulerLeader';
import { startSearch } from '@services/search/search.sync';
import { startFinanceDbCopy } from '@services/financeDb/financeDb.follow';
import { FINANCE_SHADOW_READS } from '@modules/finance/financeDatabase/financeDatabase.shadowReads';
import { expressMiddleware } from '@as-integrations/express5';
import { ApolloServerPluginDrainHttpServer } from '@apollo/server/plugin/drainHttpServer';
import { describeFetchFailure, humanFetchMessage } from '@utils/outboundFetch';
import { duplicateKeyMessage } from '@utils/mongo-error';
import { connectDB } from './config/db';
import { otpRedis } from './config/queue';
import { initRedis } from './config/redis';
import { startNotifyWorker } from '@services/notify/notify.service';
import { drainOnShutdown } from '@utils/shutdown';
import { startEmailWorker } from '@services/email/email.queue';
import { startPushWorker } from '@modules/engagement/notification/notification.push.queue';
import { startSlackAlertWorker } from '@modules/platform/slack/alerts/slackAlert.notify';
import { startAttendanceNoticeWorker } from '@modules/pods/ticket/ticket.service';
import { redisResponseCachePlugin } from './config/redisResponseCache';
import { typeDefs, typeDefsByModule, resolvers } from './modules';
import { buildContext, GraphQLContext } from './context';
import {
  surfaceFromOrigin,
  withEmailSource,
} from '@modules/content/emailLog/emailLog.service';
import { platformFromRequest } from '@modules/access/user/user.activity';
import { rbacService } from '@modules/access/role/rbac.service';
import { settingsService } from '@modules/platform/settings/settings.service';
import { occasionService } from '@modules/crm/marketing/occasions/occasion.service';
import { telemetryService } from '@modules/platform/telemetry/telemetry.service';
import { buildTelemetryFeedRouter } from '@modules/platform/telemetry/telemetry.router';
import { buildAiPromptFeedRouter } from '@modules/ai/prompt/prompt.router';
import { buildAiPromptShareRouter } from '@modules/ai/prompt/prompt.share.router';
import { buildTableApiRouter } from '@modules/platform/tableApi/tableApi.router';
import { buildMcpRouter } from '@microservices/mcp/http/mcp.router';
import { registerAskDuncitApollo } from '@modules/ai/askDuncit/mcp/askDuncit.session';
import { registerGlobalSearchApollo } from '@modules/platform/globalSearch/globalSearch.apollo';
import { buildAskDuncitVoiceRouter } from '@modules/ai/askDuncit/voice/askDuncit.voice.router';
import { buildIntelRouter } from '@modules/ai/intel/intel.router';
import { buildSpeechLiveRouter } from '@modules/ai/speech/live/speech.live.router';
import { startIntelSync } from '@modules/ai/intel/sync/intelSync.queue';
import { startWorkflows } from '@modules/ai/workflow/engine/dispatch';
import { startSpeechWorker } from '@modules/ai/speech/job/speech.worker';
import { startSimulator } from '@modules/platform/simulator/simulator.scheduler';
import { buildSimulatorRouter } from '@modules/platform/simulator/simulator.router';
import { buildClickstreamRouter } from '@modules/platform/analytics/clickstream/replay/clickstreamReplay.router';
import { seedSimulatorRegistry } from '@modules/platform/simulator/registry/simulatorRegistry.seed';
import { seedReviewWorkspace } from '@modules/crm/crmApp/reviewWorkspace.seed';
import { attachSimulatorHandlers } from '@modules/platform/simulator/sessions/simulator.socket';
import { startOpenAiModelSync } from '@modules/ai/openaiModels/openaiModels.sync';
import { categoryService } from '@modules/pods/category/category.service';
import { notificationService } from '@modules/engagement/notification/notification.service';
import { notificationStreamHandler } from '@modules/engagement/notification/notification.stream';
import { policyService } from '@modules/content/policy/policy.service';
import { initSocketServer } from './realtime/io';
import {
  attachChatHandlers,
  attachStaffChatHandlers,
  attachSupportChatHandlers,
  attachVenueChatHandlers,
  startChatRetentionScheduler,
} from '@microservices/chat';
import { attachBouncerHandlers } from '@modules/support/bouncer/bouncer.socket';
import { attachChallengeHandlers } from '@modules/engagement/challenge/runtime/challenge.socket';
import { attachVenueLiveHandlers } from '@modules/venues/venueLive/venueLive.socket';
import { attachLiveUsersHandlers } from '@modules/platform/analytics/liveUsers/liveUsers.socket';
import { attachCallHandlers } from '@modules/crm/call/call.socket';
import { buildCallWebhookRouter } from '@modules/crm/call/call.webhook';
import { buildVobizWebhookRouter } from '@modules/crm/call/vobiz/vobiz.webhook';
import { attachCallStreamServer } from '@modules/crm/call/realtime/realtime.server';
import { buildShiprocketWebhookRouter } from '@modules/commerce/shiprocket/shiprocket.webhook';
import { buildPayoutWebhookRouter } from '@modules/finance/payout/payout.webhook';
import { buildVenueApiRouter } from '@modules/venues/publicApi/venueApi.router';
import { buildOnboardingApiRouter } from '@modules/survey/integration/onboardingApi.router';
import { buildCampaignTrackingRouter } from '@modules/crm/marketing/tracking.router';
import { buildShortLinkRouter } from '@modules/crm/marketing/shortLink.router';
import { buildWebsiteExperienceRouter } from '@modules/crm/marketing/websiteExperience/shared/wx.router';
import { startNgrokTunnel } from '@config/ngrok';
import { websiteContentService } from '@modules/content/websiteContent/websiteContent.service';
import { buildRecordingWebhookRouter } from '@modules/crm/call/recordingWebhook';
import { startCampaignJobs } from '@modules/crm/marketing/campaigns/campaignTick';
import { crmService } from '@modules/crm/crm/crm.service';
import { surveyService } from '@modules/survey/survey.service';

async function safeSeed(name: string, fn: () => Promise<void>) {
  try {
    await fn();
  } catch (err) {
    // A single subsystem failing must not crash the whole API. Nginx would
    // otherwise return 502s to every client until the container restarts.
    logs.server.error('bootstrap', 'safeSeed', { error: err, name, msg: `${name} failed` });
  }
}

async function bootstrap() {
  // First, so a stray rejection or throw during boot is logged like any other.
  registerProcessHandlers();
  await connectDB();
  // Redis response cache (gated on REDIS_URL — a no-op without it, so local
  // dev and tests run cache-less). `?noRedis=true` on any portal/mWeb URL
  // bypasses it per request via the x-no-redis header.
  initRedis();
  // Opened now, so the first one-time code after a deploy already finds it ready.
  otpRedis();
  await safeSeed('rbac', () => rbacService.seedDefaults());
  await safeSeed('simulatorRegistry', () => seedSimulatorRegistry());
  // Sample leads on the review server only; a no-op on every other stack.
  await safeSeed('reviewWorkspace', async () => {
    await seedReviewWorkspace();
  });
  // Fresh databases (e.g. a new staging replica) get the root super admin
  // created on first boot; existing databases no-op.
  await safeSeed('superAdmin', async () => {
    const { userService } = await import('@modules/access/user/user.service');
    await userService.ensureSuperAdmin();
  });
  // Data migration: collapse legacy pod_type values (NATIVE_* / NON_NATIVE_*)
  // to FREE/PAID before traffic is served — the GraphQL enum no longer
  // carries the legacy values, so unmigrated docs would fail to resolve.
  //
  // EXPLICITLY GATED, never implicit. An earlier version ran unconditionally on
  // every boot, and a local `pnpm dev` with .env pointing at the live cluster
  // rewrote production data that the DEPLOYED enum could not represent — a
  // production outage from a dev-machine boot. Data migrations only run when
  // the environment says so; deploy.yml sets this for the release that ships
  // the new enum, local dev never does.
  if (process.env.RUN_POD_TYPE_MIGRATION === '1') {
    await safeSeed('podTypeMigration', async () => {
      const { migrateLegacyPodTypes } = await import('@modules/pods/pod/pod-type.migration');
      await migrateLegacyPodTypes();
    });
  }
  // Instant booking: every venue gets its pricing from the slots it already
  // published; venues with none are logged as needing manual setup. Gated like
  // the migrations above; idempotent (only unset pricing is filled).
  if (process.env.RUN_VENUE_PRICING_BACKFILL === '1') {
    await safeSeed('venuePricingBackfill', async () => {
      const { backfillVenuePricing } = await import('@modules/venues/venuePricing/venuePricing.migration');
      logs.server.info('bootstrap', 'venuePricingBackfill', await backfillVenuePricing());
    });
  }
  // Hosts onboarded before own-venue pods start with both commissions equal.
  // Gated like the migrations above, and it stamps itself so it runs once.
  if (process.env.RUN_OWN_VENUE_RATE_BACKFILL === '1') {
    await safeSeed('ownVenueRateBackfill', async () => {
      const { backfillOwnVenueRates } = await import('@modules/venues/hostVenue/hostVenue.rates.migration');
      logs.server.info('bootstrap', 'ownVenueRateBackfill', await backfillOwnVenueRates());
    });
  }
  /*
    Give the Club Admins who predate the onboarding record one.

    Gated like the pod-type migration above, and for the same reason: it is a
    one-off for the release that ships it, not a rule. Ungated it would run on
    every boot and quietly recreate a record an operator had deliberately hard-
    deleted, because deleting the record does not revoke the role.

    It exists at all because the backfill was a mutation somebody had to
    remember to call — and nobody did, so the Onboarded Club Admins table sat
    empty in production with three admins in the database.
  */
  if (process.env.RUN_CLUB_ADMIN_BACKFILL === '1') {
    await safeSeed('clubAdminBackfill', async () => {
      const { clubAdminProfileService } = await import(
        '@modules/clubs/clubAdminProfile/clubAdminProfile.service'
      );
      const result = await clubAdminProfileService.backfill();
      logs.server.info('bootstrap', 'clubAdminBackfill', result);
    });
  }

  /*
    Give an id to every legal record written before that id existed.

    Contracts are new, so there it repairs nothing on most databases. Documents
    and policies are not: each one already in the collection predates its id and
    would otherwise show a dash forever where its permanent handle belongs. All
    three are idempotent and cheap — they only look for the missing.
  */
  await safeSeed('legalEntityIds', async () => {
    const [{ contractService }, { legalDocumentService }, { policyService }, { grievanceService }] =
      await Promise.all([
        import('@modules/content/contract/contract.service'),
        import('@modules/content/legalDocument/legalDocument.service'),
        import('@modules/content/policy/policy.service'),
        import('@modules/content/grievance/grievance.service'),
      ]);
    const contracts = await contractService.backfillIds();
    const documents = await legalDocumentService.backfillIds();
    const policies = await policyService.backfillIds();
    const grievances = await grievanceService.backfillIds();
    const repaired =
      contracts.repaired + documents.repaired + policies.repaired + grievances.repaired;
    if (repaired > 0) {
      logs.server.info('bootstrap', 'legalEntityIds', {
        contracts,
        documents,
        policies,
        grievances,
      });
    }
  });
  // Address repair: puts back the address parts a photo-only profile save
  // blanked before a674d8e26, from the change log. Only fills parts that are
  // still blank and untouched since, so it is safe on every boot.
  await safeSeed('wipedAddressRepair', async () => {
    const { repairWipedAddresses } = await import('@modules/access/user/user.addressRepair');
    const result = await repairWipedAddresses();
    if (result.users > 0) logs.server.info('bootstrap', 'wipedAddressRepair', result);
  });
  // Studio apps' package names and bundle IDs into this database's Tech portal
  // entries. Only fills blanks, so it is safe on every boot.
  await safeSeed('studioIdentifiers', async () => {
    const { fillStudioIdentifiers } = await import('@modules/platform/appBuild/studioIdentifiers.seed');
    const result = await fillStudioIdentifiers();
    if (result.filled.length + result.taken.length + result.noEntry.length > 0) {
      logs.server.info('bootstrap', 'studioIdentifiers', result);
    }
  });
  // Catalogue repair: brand names copied from the brand record. Only fills
  // empty values, so it is safe on every boot.
  await safeSeed('storeCatalogue', async () => {
    const { migrateStoreCatalogue } = await import('@modules/commerce/store/store.migration');
    const result = await migrateStoreCatalogue();
    if (result.brands_named + result.price_histories_started > 0) logs.server.info('bootstrap', 'storeCatalogue', result);
  });
  // The Settings › Shipping pincode list moves to its own collection once,
  // then the old field is emptied — a no-op on every later boot.
  // "For the slot" is retired: those offers were always priced as FLAT. Only
  // PER_SLOT rows match, and FLAT is readable by every release, so it is safe
  // on every boot.
  await safeSeed('perSlotOffers', async () => {
    const { migratePerSlotOffers } = await import('@modules/venues/venueOffer/venueOffer.migration');
    const result = await migratePerSlotOffers();
    if (Object.values(result).some((count) => count > 0)) logs.server.info('bootstrap', 'perSlotOffers', result);
  });
  // The minimum spend moved into Fees & Minimum Spend (settings.offers): each
  // venue's amount is copied once. Additive (pricing.min_spend stays for a
  // rollback) and idempotent, so it is safe on every boot.
  await safeSeed('notetakerDefaults', async () => {
    const { migrateNotetakerDefaults } = await import('@modules/ai/notetaker/notetaker.migration');
    await migrateNotetakerDefaults();
  });
  await safeSeed('venueMinSpend', async () => {
    const { migrateVenueMinSpend } = await import('@modules/venues/venue/venue.minSpend.migration');
    const result = await migrateVenueMinSpend();
    if (result.venues > 0) logs.server.info('bootstrap', 'venueMinSpend', result);
  });
  await safeSeed('storeServiceablePincodes', async () => {
    const { migrateServiceablePincodes } = await import('@modules/commerce/store/store.migration');
    const result = await migrateServiceablePincodes();
    if (result.pincodes_moved > 0) logs.server.info('bootstrap', 'storeServiceablePincodes', result);
  });
  // The pet store's home page laid out for its new design, once: old bands are
  // switched off, never deleted.
  await safeSeed('storeHomeDesign', async () => {
    const { migrateHomeDesign } = await import('@modules/commerce/store/store.homeDesign.migration');
    const result = await migrateHomeDesign();
    if (result.sections_added > 0) logs.server.info('bootstrap', 'storeHomeDesign', result);
  });
  // More breeds, example combos and shelf filters for a store already laid out, once.
  await safeSeed('storeContent', async () => {
    const { migrateStoreContent } = await import('@modules/commerce/store/store.content.migration');
    const result = await migrateStoreContent();
    if (result.batch_added > 0) logs.server.info('bootstrap', 'storeContent', result);
  });
  // Pet-store tickets leave Duncit's support queue for the store's own.
  await safeSeed('storeTickets', async () => {
    const { moveStoreTickets } = await import('@modules/commerce/storeSupport/storeTicket.migration');
    const result = await moveStoreTickets();
    if (result.moved > 0) logs.server.info('bootstrap', 'storeTickets', result);
  });
  await safeSeed('settings', () => settingsService.seedDefaults());
  // Marketing → Occasions: ship any built-in festival look the database does not have yet.
  await safeSeed('occasions', async () => {
    const added = await occasionService.seedBuiltins();
    if (added > 0) logs.server.info('bootstrap', 'occasionLooks', { added });
  });
  await safeSeed('settingsCaches', () => settingsService.refreshDerivedCaches());
  // Telemetry: seed the singleton, prime the log-funnel runtime flags, then wire
  // the DB-persist handler so selected-level logs start recording.
  // The WhatsApp/email sweeps read their cutoff off the global row's
  // `enabled_at`; a database switched on before that field existed has none.
  await safeSeed('waEnabledAt', async () => {
    const { pinned } = await whatsappAdminService.seedGlobalEnabledAt();
    if (pinned > 0) logs.server.info('bootstrap', 'waEnabledAt', { pinned });
  });
  await safeSeed('telemetry', () => telemetryService.seedDefaults());
  telemetryService.enableIngestion();
  // Rate limiting: the master switch, the shipped rules and the catalogue of
  // systems, so the Tech console has something to show on a fresh database.
  // The flush timer is what carries the per-rule and per-system counters from
  // memory (where the hot path writes them) into Mongo (where the console
  // reads them).
  await safeSeed('rateLimit', () => seedRateLimitDefaults());
  startRateLimitFlush();
  // Sync the latest mobile app version into the DB from the APP_VERSION env
  // (set by the deploy workflow from app.json) — updates on every push/boot.
  await safeSeed('appVersion', () => settingsService.applyEnvVersion());
  await safeSeed('category', () => categoryService.seedDefaults());
  await safeSeed('videoGenProfiles', () => seedVideoProfiles());
  await safeSeed('vapid', () => notificationService.ensureVapid());
  await safeSeed('policy', () => policyService.seedDefaults());
  // Corrected legal wording. A policy Legal has edited since is left alone.
  await safeSeed('policyWording', async () => {
    const { reworded } = await policyService.applyRewordings();
    if (reworded.length > 0) logs.server.info('bootstrap', 'policyWording', { reworded });
  });
  await safeSeed('storeWording', async () => {
    const { applyStoreWording } = await import('@modules/commerce/storeLegal/storePolicyWording');
    const result = await applyStoreWording();
    if (result.reworded.length > 0 || result.page_added) logs.server.info('bootstrap', 'storeWording', result);
  });
  // Stamp the signup-acceptance flag onto policies written before it existed,
  // so the admin console filters the same set the signup gate actually asks for.
  await safeSeed('policySignupFlag', async () => {
    const { repaired } = await policyService.backfillSignupAcceptance();
    if (repaired > 0) {
      logs.server.info('bootstrap', 'policySignupFlag', { repaired });
    }
  });
  // Stamp the launched flag onto cities saved before it existed, so Admin >
  // Locations' Launch Status filter matches every city the app treats as launched.
  await safeSeed('locationLaunched', async () => {
    const { locationService } = await import('@modules/platform/location/location.service');
    const { repaired } = await locationService.backfillLaunched();
    if (repaired > 0) {
      logs.server.info('bootstrap', 'locationLaunched', { repaired });
    }
  });
  // Stamp the derived `live` flag on partner brands saved before it existed.
  // Brands already selling stay on the pod shop (integration_waived).
  await safeSeed('ecommBrandLive', async () => {
    const { ecommBrandService } = await import('@modules/venues/ecommBrand/ecommBrand.service');
    const result = await ecommBrandService.backfillLive();
    if (result.repaired > 0) {
      logs.server.info('bootstrap', 'ecommBrandLive', result);
    }
  });
  // Credentials brands typed in before the Partners Integrations page existed
  // become saved connections of their owner, so the page lists them and the
  // wizard shows them as picked. Idempotent: a linked brand is never re-read.
  await safeSeed('partnerIntegrations', async () => {
    const { partnerIntegrationService } = await import('@modules/venues/ecommBrand/partnerIntegration.service');
    await partnerIntegrationService.backfillFromBrands();
  });
  // What every existing translation was written against, recorded once so it
  // can be seen to fall out of date with English. Must run BEFORE the shipped
  // English below is revised, or a reword in this boot would read as in sync.
  await safeSeed('localizationSyncBaseline', async () => {
    const { aiTranslateService } = await import('@modules/platform/localization/aiTranslate.service');
    const stamped = await aiTranslateService.baselineSync();
    if (stamped > 0) logs.server.info('bootstrap', 'localizationSyncBaseline', { stamped });
  });
  // Every key the platform ships copy for, into Localization.
  // This used to happen only when somebody opened that page and pressed
  // "Import app keys", so a fresh environment — or any key added since the
  // last time anyone pressed it — sat untranslatable. Create-only: an
  // existing row keeps its translations, except English that was reworded in
  // code and never edited here (copy-revisions.ts).
  await safeSeed('localization', async () => {
    const { localizationService } = await import('@modules/platform/localization/localization.service');
    const created = await localizationService.seedDefaults();
    const revised = await localizationService.reviseShippedCopy();
    if (created > 0 || revised > 0) logs.server.info('bootstrap', 'localization', { created, revised });
  });
  // Every AI feature reads its system prompt from the AI portal's Prompt
  // Library; this puts the shipped defaults there on first boot.
  await safeSeed('aiPrompts', async () => {
    const { aiPromptService } = await import('@modules/ai/prompt/prompt.service');
    await aiPromptService.seedDefaults();
  });
  // The OpenAI rate card. Every usage row is priced when it is written, so a
  // missing rate is not repairable later — seed it before anything can call out.
  await safeSeed('openAiPrices', async () => {
    const { openAiUsageService } = await import('@modules/ai/openaiUsage/openaiUsage.service');
    await openAiUsageService.seedDefaults();
  });
  await safeSeed('emailTemplates', async () => {
    const { emailTemplateService } = await import('@modules/content/emailTemplate/emailTemplate.service');
    // Fragments first: a template imported on this same boot may already name
    // one, and a missing fragment would render it unwrapped.
    const { emailFragmentService } = await import(
      '@modules/content/emailFragment/emailFragment.service'
    );
    await emailFragmentService.seedDefaults();
    await emailTemplateService.seedDefaults();
  });
  await safeSeed('websiteContent', () => websiteContentService.seedDefaults());
  await safeSeed('websiteNav', async () => {
    const { websiteNavService } = await import('@modules/content/websiteNav/websiteNav.service');
    await websiteNavService.seedDefaults();
  });
  // Every Instagram lead saved before the one lead pipeline existed gets a pipeline lead, once.
  await safeSeed('marketingLeadsPipeline', async () => {
    const { migrateIgLeadsToPipeline } = await import('@modules/crm/marketing/leads/marketingLead.pipeline');
    await migrateIgLeadsToPipeline();
  });
  await safeSeed('venueAutoExtend', async () => {
    const { autoExtendService } = await import('@modules/venues/autoExtend/autoExtend.service');
    await autoExtendService.resumeSchedules();
  });
  await safeSeed('crmServices', () => crmService.seedServiceDefaults());
  // Lead Quality Score: version 1 of each lead type's scoring model, then a first
  // score for every lead that has none (existing leads, imports) in the background.
  await safeSeed('leadQuality', async () => {
    const { leadQualityConfigService } = await import('@modules/crm/leadQuality/leadQualityConfig.service');
    const { QUALITY_LEAD_TYPES } = await import('@modules/crm/leadQuality/leadQuality.rules');
    const { recalcRunning, startRecalc, SYSTEM_JOB_ACTOR } = await import('@modules/crm/leadQuality/leadQuality.recalc');
    await leadQualityConfigService.seedDefaults();
    for (const entity_type of QUALITY_LEAD_TYPES) {
      if (await recalcRunning(entity_type)) continue;
      await startRecalc(SYSTEM_JOB_ACTOR, { entity_type, trigger: 'BACKFILL', only_unscored: true });
    }
  });
  await safeSeed('surveyIndexes', () => surveyService.syncIndexes());
  // Universal challenge tools (Tool Master) and the ledgers' unique indexes,
  // which make score/vote retries and result publishing idempotent.
  await safeSeed('challengeEngine', async () => {
    const { challengeToolService } = await import('@modules/engagement/challenge/tools/challengeTool.service');
    const ledgers = await import('@modules/engagement/challenge/runtime/challengeLedger.model');
    await challengeToolService.seedDefaults();
    await challengeToolService.activateNewlyRunnable();
    await Promise.all([
      ledgers.ChallengeScoreEventModel.createIndexes(),
      ledgers.ChallengeVoteModel.createIndexes(),
      ledgers.ChallengeResultModel.createIndexes(),
      ledgers.ChallengeSubmissionModel.createIndexes(),
    ]);
  });
  // Drops the superseded single-field referral guard on the coin ledger so one
  // referral can pay both the referrer and the member they brought in.
  await safeSeed('coinIndexes', async () => {
    const { coinService } = await import('@modules/finance/coin/coin.service');
    await coinService.syncIndexes();
  });
  // Carries the earn rate off AppSettings and the referral amount off
  // ReferralSettings into the one document that now owns both. Skipping this
  // step resets a configured platform back to the shipped defaults.
  await safeSeed('coinSettings', async () => {
    const { coinSettingsService } = await import('@modules/finance/coin/coin.settings.service');
    await coinSettingsService.seed();
  });
  // Stamps a deletion date on requests filed before the retention window
  // existed. Skipping it leaves those rows with no date to count down from, so
  // the Tech queue shows a blank where the member's promise should be.
  await safeSeed('accountDeletionDates', async () => {
    const { accountDeletionService } = await import(
      '@modules/access/accountDeletion/accountDeletion.service'
    );
    await accountDeletionService.backfillScheduledDates();
  });
  /*
    Which accounts are sealed because their owner asked to be deleted.

    Held in memory and read on EVERY authenticated request, so it must be
    populated before the server accepts one — Duncit JWTs never expire, and an
    empty map is a map that lets every revoked token back in. This runs here,
    before `app.listen`, for exactly that reason.
  */
  await safeSeed('accountDeletionLocks', async () => {
    const { loadAccountLocks } = await import(
      '@modules/access/accountDeletion/accountDeletion.lock'
    );
    await loadAccountLocks();
  });
  /*
    The session seals, for the same reason and at the same moment: a token
    issued before its owner reset their password is refused on every request,
    and an empty map is a map that lets every one of them back in.
  */
  await safeSeed('sessionSeals', async () => {
    const { loadSessionSeals } = await import('@modules/access/auth/session-seal');
    await loadSessionSeals();
  });
  /*
    The consent version console sessions are checked against. Loaded before the
    first request for the same reason as the seals above: until it is known a
    session verified under older terms is accepted, never locked out.
  */
  await safeSeed('portalSecurityPolicy', async () => {
    const { refreshPolicyVersion } = await import('@modules/portals/portalSecurity/portalSecurity.policy');
    await refreshPolicyVersion();
  });
  // Builds the gift card unique indexes (code, payment_id, the once-only
  // redeem guard) — new unique indexes only land through syncIndexes at boot.
  await safeSeed('giftCardIndexes', async () => {
    const { giftcardService } = await import('@modules/finance/giftcard/giftcard.service');
    await giftcardService.syncIndexes();
  });
  // The physical card indexes: the unique card number and the once-only redeem
  // line in the card history.
  await safeSeed('physicalGiftCardIndexes', async () => {
    const { physicalGiftCardService } = await import(
      '@modules/finance/physicalGiftCard/physicalGiftCard.service'
    );
    await physicalGiftCardService.syncIndexes();
  });
  // The Growth Calculator's saved runs: the listing index and the unique
  // (person, request id) pair that turns a double-pressed Save into one record.
  await safeSeed('growthCalculationIndexes', async () => {
    const { growthCalculationService } = await import(
      '@modules/targets/growthCalculation/growthCalculation.service'
    );
    await growthCalculationService.syncIndexes();
  });
  // Monthly employee targets: one live target per employee per month, the
  // double-pressed Assign guard and the reminder sweep's index.
  await safeSeed('employeeTargetIndexes', async () => {
    const { employeeTargetService } = await import('@modules/targets/employeeTarget/employeeTarget.service');
    await employeeTargetService.syncIndexes();
  });
  // Our own sites and the two app stores, as a Mongo-side regex — the backfill
  // below runs in the database, so it cannot call the TypeScript classifier.
  // TWIN of shortLink.destination.ts's host rule; change one, change the other.
  const FIRST_PARTY_URL =
    '^https?://(([a-z0-9-]+[.])*duncit[.]com|play[.]google[.]com|apps[.]apple[.]com)([/:?#]|$)';
  // The old single "Social apps" entry and the old shared Meta app become one
  // entry per network and provider FACEBOOK on the accounts it connected. A
  // no-op once done; it must run before the social scheduler's first sync so
  // every account resolves its credentials by its own provider.
  await safeSeed('socialApps', async () => {
    const { migrateSocialApps } = await import('@modules/crm/marketing/social/social.migration');
    await migrateSocialApps();
  });
  // Comments stored before Social › Inbox get its status (a reviewed one is DONE)
  // and a last-activity time. A no-op once every comment has a status.
  await safeSeed('socialInbox', async () => {
    const { migrateSocialInbox } = await import('@modules/crm/marketing/social/social.inbox');
    await migrateSocialInbox();
    // Chats stored before the Chats tabs get the emails and phones written in them.
    const { migrateChatContacts } = await import('@modules/crm/marketing/social/social.chat.contacts');
    await migrateChatContacts();
  });
  // Builds the share-key unique index that makes an automatically minted share
  // link one per thing shared. Without it two people sharing the same pod at
  // the same moment each get their own link, and neither carries the pod's
  // real click count. New unique indexes only land through syncIndexes.
  await safeSeed('shortLinkIndexes', async () => {
    const { ShortLinkModel } = await import('@modules/crm/marketing/shortLink.model');
    const { ShortLinkClickModel } = await import('@modules/crm/marketing/shortLinkClick.model');
    await ShortLinkModel.syncIndexes();
    // The retention sweep deletes by age across every link at once, so it
    // needs an index that is not scoped to one link.
    await ShortLinkClickModel.syncIndexes();
    // Links minted before is_external existed carry no flag, and a missing
    // field matches neither true nor false — so the External Links page would
    // silently omit the venue-map links the apps have been minting all along.
    // One pass, and only over the rows that have no answer yet.
    await ShortLinkModel.updateMany({ is_external: { $exists: false } }, [
      {
        $set: {
          is_external: {
            $not: [
              {
                $regexMatch: {
                  input: '$destination_url',
                  regex: FIRST_PARTY_URL,
                  options: 'i',
                },
              },
            ],
          },
        },
      },
    ]);
  });
  // Builds the WhatsApp send log's unique index. It IS the idempotency: without
  // it every re-trigger of a domain event is a second billed message, and the
  // index only lands on an already-deployed database through syncIndexes.
  await safeSeed('waMessageLogIndexes', async () => {
    const { WaMessageLogModel } = await import('@modules/platform/whatsapp/waMessageLog.model');
    await WaMessageLogModel.syncIndexes();
  });
  // Builds the "one live change request per pod per role" unique partial index.
  // It IS the duplicate guard: filing a request deducts Account Health points,
  // so without this index a second tap is a second deduction for the same ask —
  // and a partial index only lands on an already-deployed database through
  // syncIndexes.
  await safeSeed('podChangeRequestIndexes', async () => {
    const { PodChangeRequestModel } = await import(
      '@modules/pods/podChangeRequest/podChangeRequest.model'
    );
    await PodChangeRequestModel.syncIndexes();
  });
  // Builds the Pod Request guards: one live request per venue↔host pair and
  // one monthly-quota row per sender. Both ARE the duplicate/limit guards, and
  // unique indexes only land on a deployed database through syncIndexes.
  await safeSeed('podPartnerRequestIndexes', async () => {
    const { PodPartnerRequestModel } = await import('@modules/venues/podPartnerRequest/podPartnerRequest.model');
    const { PartnerRequestQuotaModel } = await import('@modules/venues/podPartnerRequest/podPartnerRequest.quota');
    await PodPartnerRequestModel.syncIndexes();
    await PartnerRequestQuotaModel.syncIndexes();
  });
  // Replaces the legacy `payment_id_1` {unique, sparse} index with the model's
  // partial one. Sparse still indexes the null every free join writes, so the
  // old index let ONE free booking exist in the whole collection and refused
  // every other with E11000 — answered as "Your booking changed while joining".
  // autoIndex cannot fix it (same name, different options), only syncIndexes.
  await safeSeed('podMemberIndexes', async () => {
    const { PodMemberModel } = await import('@modules/pods/podMember/podMember.model');
    await PodMemberModel.syncIndexes();
  });
  // Creates the gift card sales policy singleton (amount presets, validity) so
  // the buy page has amounts on day one.
  await safeSeed('giftCardSettings', async () => {
    const { giftCardSettingsService } = await import(
      '@modules/finance/giftcard/giftcard.settings.service'
    );
    await giftCardSettingsService.seed();
  });
  await safeSeed('crmServicesOfferedSlugs', async () => {
    const { serviceOfferedService } = await import('@modules/crm/serviceOffered/serviceOffered.service');
    await serviceOfferedService.backfillSlugs();
  });
  // Every dropdown on the Expense form. Insert-only, so a list Finance
  // has reworded, reordered or switched off survives every redeploy — and the
  // unique {kind,key} index has to exist before the first upsert races it.
  await safeSeed('expenseOptions', async () => {
    const { expenseOptionService } = await import(
      '@modules/finance/expenseOption/expenseOption.service'
    );
    await expenseOptionService.syncIndexes();
    const created = await expenseOptionService.seedDefaults();
    if (created > 0) logs.server.info('bootstrap', 'expenseOptions', { created });
  });
  await safeSeed('crmManagedOptions', async () => {
    const { managedOptionService } = await import('@modules/crm/managedOption/managedOption.service');
    await managedOptionService.seedDefaults();
  });
  // The reasons the report dialog offers. Seeded into an empty collection
  // only, so a category Legal removed stays removed across deploys.
  await safeSeed('reportCategories', async () => {
    const { reportCategoryService } = await import('@modules/content/report/reportCategory.service');
    const created = await reportCategoryService.seedDefaults();
    if (created > 0) logs.server.info('bootstrap', 'reportCategories', { created });
  });
  // "One OPEN report per person per thing" is a unique partial index — it IS
  // the duplicate guard under two simultaneous submits, and it only lands on a
  // deployed database (dropping the old all-status unique index) through
  // syncIndexes. The backfill stamps `is_open` on rows older than the field.
  await safeSeed('contentReportIndexes', async () => {
    const { reportService } = await import('@modules/content/report/report.service');
    const backfilled = await reportService.syncIndexes();
    if (backfilled > 0) logs.server.info('bootstrap', 'contentReportIndexes', { backfilled });
  });
  await safeSeed('podPlan', async () => {
    const { podPlanService } = await import('@modules/pods/pod-plan/pod-plan.service');
    await podPlanService.seedDefaults();
  });
  // Membership tiers + the comparison rows the apps render. $setOnInsert only,
  // so a catalogue Admin has edited survives every redeploy.
  await safeSeed('membership', async () => {
    const { membershipService } = await import(
      '@modules/engagement/membership/membership.service'
    );
    await membershipService.seedDefaults();
  });

  // The shipped badge catalogue (Legend, Pack Champion, the partner badges …).
  // $setOnInsert only, so an admin's edits to a badge survive every redeploy.
  await safeSeed('badges', async () => {
    const { badgeService } = await import('@modules/engagement/badge/badge.service');
    await badgeService.seedDefaults();
  });
  // Gig Jobs categories (Photography, Catering, Sponsorship …). Create-only, so
  // Admin > Gig Categories edits survive every redeploy.
  await safeSeed('gigCategories', async () => {
    const { gigCategoryService } = await import('@modules/engagement/gigJob/gigCategory.service');
    await gigCategoryService.seedDefaults();
  });
  // Tech > E2E Tests > Flows: every journey the codebase ships. Additive only,
  // so a flow or sub flow a tech admin has edited survives every redeploy.
  await safeSeed('e2eFlows', async () => {
    const { seedE2eFlowCatalogue } = await import('@modules/platform/e2eFlow/e2eFlow.seed');
    await seedE2eFlowCatalogue();
  });
  // The manual test board's default columns, written once when none exist.
  await safeSeed('manualTestBoard', async () => {
    const { seedManualTestBoard } = await import('@modules/platform/manualTest/manualTest.seed');
    await seedManualTestBoard();
  });
  // Status-page incidents: seed minimum historical data so the 90-day chart
  // and Incidents feed render (gated to staging / STATUS_SEED_INCIDENTS=1).
  await safeSeed('statusIncidents', async () => {
    const { seedStatusIncidents } = await import('./observability/incident.seed');
    await seedStatusIncidents();
  });

  // One process in the cluster runs the jobs below that must not run twice
  // (utils/clusterJob.ts). Started first, so the lease is settled before the
  // earliest of them ticks. The samplers and flushers further down are per
  // process by nature and do not take part.
  startSchedulerLease();

  // OpenSearch: every process learns which searches it answers, and the leader
  // builds the indexes and follows MongoDB's changes. A no-op without OPENSEARCH_URL.
  startSearch();

  // PostgreSQL: the leader copies the financial records there and keeps the copy in step.
  // MongoDB still owns them. A no-op without POSTGRES_URL.
  startFinanceDbCopy(FINANCE_SHADOW_READS);

  // Job queue consumers (gated on REDIS_QUEUE_URL — a no-op without it). Every
  // process consumes; BullMQ hands each job to one of them, and the notify
  // queue's global concurrency keeps AiSensy at one message in flight.
  startNotifyWorker();
  // Notices to many mailboxes, pushes, Slack alerts and attendance notes: queued
  // by the request that caused them, sent from here.
  startEmailWorker();
  startPushWorker();
  startSlackAlertWorker();
  startAttendanceNoticeWorker();
  drainOnShutdown();

  // Status-page history: probe every monitored service every 5 minutes.
  if (process.env.NODE_ENV !== 'test' && process.env.STATUS_PROBES_DISABLED !== '1') {
    startStatusScheduler();
  }

  // Draft-pod retention: delete drafts past the admin-configured window daily.
  startPodDraftCleanupScheduler();

  // Chat retention: pod rooms some hours after the pod ends, club messages by age.
  startChatRetentionScheduler();

  // Rented items: release unmarked deposits, then raise the venues' rental payouts. Hourly.
  startRentalScheduler();

  // Auto Pods: expire offers whose slot date passed, recover stuck materializations.
  startAutoPodSweepScheduler();

  // Pod auto-cancel: inside the admin-configured lead window, cancel pods whose
  // settlement would leave the host side negative, refunding attendees under
  // each venue's cancellation policy. Off until an admin enables it.
  startPodAutoCancelScheduler();
  startMinPaidGuestsScheduler();

  // Club Admin host performance: once Pod Settings' day of the month arrives,
  // snapshot every host's month in each club and (when switched on) send the
  // host + club-admin performance messages. Hourly tick, one run per month.
  startHostPerformanceScheduler();

  // Held cancellation refunds: pay every one whose pod has now started, which
  // is also the moment its cancellation stopped being revocable. Nothing to do
  // unless an admin turned the hold on.
  startRefundHoldReleaseScheduler();

  // Cancelled pods whose refunds stopped half way (a restart, a database
  // hiccup): finish them, so no guest of a cancelled pod is left unpaid.
  startCancellationRefundScheduler();

  // Back-out refunds: remind Finance once about each one still unpaid as its
  // due date comes up. Pays nothing itself.
  startBackoutRefundReminders();

  // Venue slot requests: once a slot has started, an unanswered request can no
  // longer be answered — decline it so the host is told and the slot frees up.
  startSlotRequestExpiryScheduler();
  // A pod at a host's own venue whose date passed unapproved is closed, and its host told.
  startHostVenueExpiryScheduler();
  startVenueRequestPushScheduler();

  // Duncit Coin expiry: take back the unspent part of every grant whose date
  // (Loyalty > Duncit Coin > Coin Settings, 30 days by default) has passed.
  startCoinExpiryScheduler();

  // Pod-shop cancellations and refunds cut off half way (a restart, a crash):
  // finish them, so no buyer is left with a cancelled order and no money back.
  startPodShopRefundScheduler();

  // Brand/product deletion requests: carry out the approved ones whose date has
  // come, once every order and return on them is settled (Products portal).
  startCatalogDeletionScheduler();

  // Telemetry retention: delete persisted logs/bugs past the admin window daily.
  startTelemetryCleanupScheduler();

  // The same, for recorded rate-limit breaches.
  startRateLimitCleanupScheduler();

  // Duncit Intel: the connector sync worker (BullMQ intel-sync) and the
  // reconciliation job that keeps every connector fresh. See modules/ai/intel.
  startIntelSync();
  // Tech portal App Web Simulator: open browsers, recordings and the render queue.
  startSimulator();
  // Duncit Workflows: the run queue, schedules, waits and takeovers.
  startWorkflows();

  // Speech Intelligence: the transcription queue, its sweep and the engine settings.
  startSpeechWorker();

  // OpenAI models: live prices, efforts and shutdown dates, twice a day.
  startOpenAiModelSync();

  // GraphQL Monitor (Tech portal): fold the minute of per-operation timings the
  // plugin counted in memory into the rollups, and re-read its settings.
  startGraphqlMonitorFlusher();

  // Mail automation: read each connected Gmail mailbox forward from its cursor,
  // open a ticket for every new conversation and acknowledge it once.
  startMailAutomationScheduler();

  // Email warm-up: send the pool's due warm-up mail, file and answer it in the
  // receiving Gmail mailboxes, refresh each mailbox's health.
  startEmailWarmupScheduler();

  // AI portal automation: wake runs whose delay is up, time out unanswered waits.
  startAutomationScheduler();
  // Marketing › Outreach: walk due sequence enrollments every five minutes.
  startOutreachScheduler();
  // Growing audience lists: new matches join every hour.
  startAudienceListScheduler();

  // Campaigns: what is due starts, what was launched is prepared, and a batch goes out.
  startCampaignJobs();
  // CRM WhatsApp: send running bulk messages one at a time within their limits,
  // watch the linked number and read its new messages every minute.
  startWaLeadSchedulers();
  // OpenWA: keep Duncit’s webhook on every linked account; drop events and audit past retention.
  startOpenWaSchedulers();
  startClubWaDispatcher();

  // Social Accounts (Marketing): re-read each connected Page, channel and
  // profile every few hours — posts, numbers, new comments — and send the new
  // comments through the AI review.
  startSocialAccountsScheduler();
  startSocialAutomationScheduler();
  startSocialFollowersScheduler();
  startMetaAdsScheduler();

  // Marketing agents: every fifteen minutes, run the enabled agents whose
  // time has come as one orchestrator run with a child run per agent.
  startMarketingAgentScheduler();

  // Competitors: every fifteen minutes, read the accounts that are due, then at
  // most one comparison with Duncit and one search of the internet.
  startCompetitorScheduler();

  // Pod promotions: every fifteen minutes, make the carousel, tracking link and
  // scheduled post for each upcoming pod the settings select, and keep waiting
  // posts in step with their pods.
  startPodPromoScheduler();

  // Short links: delete every recorded click past the retention window an
  // admin set in Marketing > External Links > Privacy. A stated window that
  // nothing enforces is not a retention policy.
  startShortLinkRetentionScheduler();

  // Usage analytics and stale contact invites: the GDPR storage limits —
  // clickstream and daily pings for 13 months, non-members' numbers for 90 days.
  startAnalyticsRetentionScheduler();
  startContactInviteRetentionScheduler();
  // Clickstream & Behaviour: retention, aggregation and resource jobs, each on its own schedule (Analytics › Scheduler & Audit).
  startClickstreamScheduler();

  // Uploads: close links and chunked uploads nobody finished, and remove their parts.
  startUploadSessionSweeper();
  // MCP downloads (uploads_download_file): remove each file soon after its 10-minute link dies.
  startMcpDownloadSweeper();

  // Payments: adopt captures Razorpay took while the client was gone, and
  // re-run finalization side effects that failed the first time round.
  startPaymentReconciler();
  // Failed-payment refunds whose end no webhook reported: finish them from Razorpay.
  startFailedPaymentRefundPoller();
  // Razorpay deliveries we accepted and then failed to apply: apply them again.
  startRazorpayWebhookReplay();
  // Pod payment refunds (cancellations, Finance refunds, Backouts): send what was
  // queued, retry what failed, and confirm what Razorpay has not reported yet.
  startGatewayRefundSweep();

  // Venue food orders are paid to the venue's own Razorpay account, outside the
  // payment finalizer — they get their own capture and refund sweep.
  startVenueFoodReconciler();
  // Venue Smart POS: finish UPI payments and refunds a till started (never makes a QR; runs whatever the flags say).
  startVenuePosSweep();
  startVenuePlanSweep();
  // Strategic Onboarding: link finished onboardings to the CRM, start scheduled research.
  startStrategicScheduler();
  // Strategic Nearby Mapping: make every nearby list again from the CRM when its settings say so.
  startStrategicMapScheduler();

  // Pet store: email everyone waiting on a product that is back in stock.
  startStoreScheduler();
  // Grievances and store complaints: resend a missed acknowledgement, warn staff before the legal limit.
  startRedressScheduler();
  startShiprocketScheduler();
  // Pod Shop: the "your cart is calling" reminder email (Products > Cart Settings).
  startProductCartReminderScheduler();

  // Database backups: a one-minute tick that takes the archive when the
  // admin-configured window has passed (Tech > Database > Backups; off until
  // an operator turns it on) and prunes past the keep-last count.
  startDbBackupScheduler();
  startPostgresBackupScheduler();

  // App Store pushes: an upload, then Apple's processing, then the listing and
  // the review submission — longer than any request, and longer than a deploy.
  // The row records each step; this carries on whatever a restart interrupted.
  startAppStoreReleaseScheduler();

  // Store releases: a half-hourly read of App Store Connect that opens an
  // issue (advice, mail, Slack) for every newly rejected or awaiting version,
  // and raises every open issue again past the configured reminder window.
  startStoreReleaseScheduler();
  // App builds: only the newest builds per app, environment and platform keep their files (the store filled the disk).
  startBuildRetentionScheduler();
  // Meeting Notetaker: sends the bot to due meetings, follows it, stores and transcribes its audio, writes the notes.
  startNotetakerScheduler();
  // Reel Studio cloud renders: closes, or re-dispatches, the ones whose GitHub run ended without telling us.
  startReelRenderWatchdog();
  // Analytics > App Insights: copies Google Play's and App Store Connect's daily reports in once a day.
  startAppInsightsScheduler();

  // End-to-end tests: a one-minute tick that dispatches the E2E workflow when
  // the admin-configured window has passed (Tech > E2E Tests > Settings,
  // nightly at 03:00 by default). The workflow declares no cron of its own, so
  // this is the only thing that starts a scheduled run.
  startE2eRunScheduler();
  // Times out stuck unit runs and trims old unit/regression detail past retention.
  startUnitTestRunSweeper();

  // Analytics reports: a one-minute tick that mails each subscriber their
  // dashboards, with the PDF attached, when their daily or weekly slot has
  // passed (Analytics > Settings > Analytics Mails; off until turned on).
  startAnalyticsMailScheduler();
  // Analytics alerts: every active alert's tile, read once an hour; a tripped one
  // mails its people (Analytics > Settings > Alerts).
  startAnalyticsAlertScheduler();

  // The live pulse (requests/s, real users online, event-loop lag) the Tech
  // portal reads, and the five-second sampler that records a stress run's time
  // series and enforces its guardrails (Tech > Stress Testing). The sampler is
  // a single indexed query while no run is live.
  startServerPulse();
  startStressTestSampler();
  // Tech > Server > Info's month of history: one host sample every five
  // minutes (CPU, memory, disk, latency, containers), expired by TTL.
  startServerHistorySampler();

  // Account deletions: a one-minute tick that carries out requests whose grace
  // period has run out (Admin Panel > Settings > Account deletion; off until an
  // operator turns it on), plus the safety-net refresh of the seal map above.
  startAccountDeletionScheduler();
  startAccountLockRefresh();
  // The same safety net for the password-reset session seals.
  startSessionSealRefresh();
  // And the console consent version, re-read each minute so a Legal edit reaches it.
  startPolicyVersionRefresh();

  // WhatsApp: the scenarios no domain event can fire — the pod reminder, the
  // nudge to complete a finished pod, an unanswered slot request, a released
  // seat nobody took, and the four feedback asks once a pod has ended. Runs on
  // the scheduler leader only, like every job above.
  startWhatsappScheduler();
  // Onboarding calls: a reminder to the applicant ahead of a scheduled meeting
  // (Onboarding > Meetings > Availability sets how far ahead).
  startMeetingReminderScheduler();
  // Signed onboarding callbacks and OpenWA notices: retries with backoff, then dead-letter.
  startOnboardingDeliveryScheduler();
  // One nudge to a member who left a pod checkout unpaid (Admin > Pods > Pod
  // Settings > Unfinished Booking Nudge).
  startCheckoutNudgeScheduler();
  // A reminder a few days before a member's coins lapse (Loyalty > Duncit Coin).
  startCoinExpiryReminderScheduler();
  startVideoGenRetention();
  // Loyalty commission offers: messages still owed to members, and the usage
  // records of pods that settled or were cancelled meanwhile.
  startCommissionOfferScheduler();
  // Month-end reminders to employees who have not reported on their monthly
  // target yet (Targets > Settings sets the window).
  startEmployeeTargetReminderScheduler();
  startEngagementRefreshScheduler();
  // HR payroll: drafts runs when HR switched the scheduler on, pays released runs on their pay day.
  startPayrollScheduler();
  startPayoutSweep();
  // HR: exits whose notice period has ended become EXITED and lose the
  // Employee console (HR > Employees > Exit).
  startHrExitSweepScheduler();

  const app = express();
  const httpServer = http.createServer(app);

  /*
    Socket timeouts, set explicitly because Node's defaults are wrong behind a
    reverse proxy. Node drops an idle keep-alive socket after 5s while nginx
    keeps its upstream connection open far longer, so nginx regularly writes a
    request onto a socket Node has just decided to close — which surfaces to the
    client as an intermittent 502 / "socket hang up" that no application code
    explains. Each value below is chosen relative to deploy/nginx/duncit.com.
  */
  // Longer than nginx's upstream keepalive, so Node is never the side that
  // closes an idle connection first and nginx never races that close.
  httpServer.keepAliveTimeout = 65_000;
  // Node requires this to exceed keepAliveTimeout; otherwise a socket reused
  // right at the boundary is torn down mid-headers.
  httpServer.headersTimeout = 66_000;
  // Pinned to the LONGEST proxy_read_timeout in front of us, which is the
  // /upload block's 900s — requestTimeout is per-server and cannot be raised for
  // one route. It measures time-to-receive the whole request, and /upload is the
  // only route where that is a real duration: a 60–150 MB build artifact streams
  // in with proxy_request_buffering off, so the clock runs while the CI runner
  // uploads. Everything else is shielded by nginx buffering the request body
  // before Node sees a byte, so the longer window is not slow-loris exposure.
  httpServer.requestTimeout = 900_000;

  // Trust the nginx reverse proxy so req.ip / X-Forwarded-* are honoured.
  app.set('trust proxy', 1);

  // Do not advertise the framework, and pin every response to its declared
  // type. The front-ends get the same headers from deploy/nginx/spa.conf; there
  // is no X-Frame-Options here because the API serves no page worth framing.
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    next();
  });

  // Carry the caller (verified account, address, user agent, device id) through
  // the whole request, so every `logs.server.*` written while handling it is
  // attributed without four hundred call sites having to pass it along.
  // Mounted before every route, including /graphql — read `trust proxy` above
  // first: req.ip is only the real client because of it.
  app.use(requestIdentityMiddleware);

  // Count every request into the live pulse (Tech > Stress Testing). After the
  // identity store, so "real users online" is read off the verified caller.
  app.use(serverPulseMiddleware);

  // Rate limiting for every NON-GraphQL route (uploads, webhooks, the public
  // API, the feeds). /graphql is governed by rateLimitPlugin instead, which is
  // the only place that can see which fields a document selects. Mounted here
  // so a route added below is covered without anyone remembering to add it.
  app.use(rateLimitMiddleware);

  // Surface GraphQL errors as logs. console.error is forwarded to SignOz by
  // ./otel when telemetry is on. The LEVEL is not uniform: a refusal the caller
  // has to fix (not signed in, no billing address, wrong portal) is a warn, and
  // only a genuine server/gateway fault is an error — see graphqlErrorLevel.
  const graphqlErrorLogger: ApolloServerPlugin<GraphQLContext> = {
    async requestDidStart() {
      return {
        async didEncounterErrors(ctx) {
          for (const err of ctx.errors) {
            const code = (err.extensions?.code as string | undefined) ?? 'GRAPHQL_ERROR';
            // A bare "fetch failed" is undebuggable — log the undici cause too.
            const cause = describeFetchFailure(unwrapResolverError(err));
            logs.server[graphqlErrorLevel(code)]('graphql', ctx.operationName ?? 'anonymous', {
              // The failure itself, not only its text. A Bug takes its title and
              // its fingerprint from `error`, and falls back to the COMPONENT
              // when a record carries none — which named every GraphQL bug after
              // the operation that tripped it ("Error: MobilePexelsSearch") and
              // filed one such row per operation instead of one per fault.
              error: err,
              code,
              message: cause ? `${err.message} (${cause})` : err.message,
              path: err.path?.join('.'),
            });
          }
        },
      };
    },
  };

  const apollo = new ApolloServer<GraphQLContext>({
    typeDefs,
    resolvers,
    // Rate limiting counts requests, not their cost: one cyclic, deeply nested
    // query is a single request that can still make thousands of reads.
    validationRules: [depthLimitRule(MAX_QUERY_DEPTH)],
    // Node's fetch reports every outbound transport failure as the same bare
    // "fetch failed" and hides the reason (DNS, refused, TLS, timeout) in
    // error.cause. Any resolver that lets one escape would hand clients those
    // two words — rewrite it with the actual reason instead.
    formatError(formatted, error) {
      const unwrapped = unwrapResolverError(error);
      // A unique index that rejects a write throws MongoDB's E11000 sentence,
      // which names the collection, the index and the raw key. That is a note
      // for whoever runs the database, not an answer for whoever pressed Save —
      // and every surface reads its failures out of this one response.
      const duplicate = duplicateKeyMessage(unwrapped);
      if (duplicate) {
        return {
          ...formatted,
          message: duplicate,
          extensions: { ...formatted.extensions, code: 'CONFLICT' },
        };
      }
      const detail = describeFetchFailure(unwrapped);
      if (!detail) return formatted;
      // The reason in words for the person who pressed the button; the undici
      // code kept in `reason` for the log and the Tech portal's Error Logs.
      // `outboundFetch` already does this for calls that name their service —
      // this catches the ones that still fetch bare.
      const message = humanFetchMessage('That service', unwrapped) ?? `Upstream request failed (${detail})`;
      return {
        ...formatted,
        message,
        extensions: { ...formatted.extensions, code: 'BAD_GATEWAY', reason: detail },
      };
    },
    plugins: [
      ApolloServerPluginDrainHttpServer({ httpServer }),
      graphqlErrorLogger,
      // A query may read financial records from PostgreSQL; a mutation never does.
      onlyLooksPlugin,
      // Ahead of the rate limiter and the cache, so its clock starts before
      // either runs — a refused or cached request is timed like any other.
      graphqlMonitorPlugin,
      // Before the cache: a refused request must not be answered from Redis.
      rateLimitPlugin,
      // Says on the response that an AI limit stopped something, for the app to explain.
      aiLimitPlugin,
      redisResponseCachePlugin,
    ],
  });

  await apollo.start();
  // Bulk deletes a previous process left RUNNING carry on from their cursor.
  // Not before start: a job runs against the schema Apollo has just built.
  await safeSeed('backgroundJobs', async () => {
    const { backgroundJobService } = await import('@modules/platform/backgroundJob/backgroundJob.service');
    await backgroundJobService.resume();
  });

  if (process.env.NODE_ENV !== 'production') {
    app.use(cors({ origin: true, credentials: true }));
    app.options('/{*splat}', cors({ origin: true, credentials: true }));
  }

  // 70mb covers a base64-inflated 50 MB document upload (50 MB raw ≈ 67 MB base64)
  // so the upload service's size checks are the real gate, not the body parser.
  app.use(
    '/graphql',
    express.json({ limit: '70mb' }),
    // Every email sent while handling this request is attributed to the surface
    // that made it — native, mWeb, a website, a portal — read from the Origin
    // the browser already sends. Threading a `source` argument through forty
    // send sites would be forty chances to forget it, and a background job has
    // no request to thread it from; anything outside a request is SERVER, which
    // is exactly what it is.
    (req, _res, next) => {
      withEmailSource(surfaceFromOrigin(req.headers.origin, platformFromRequest(req)), next);
    },
    expressMiddleware(apollo, { context: buildContext })
  );

  // Recorded-call recording callback — refuses anything not signed by Twilio.
  app.use('/twilio', buildRecordingWebhookRouter());

  // CRM softphone + AI call Twilio webhooks (parses its own urlencoded bodies).
  app.use('/twilio', buildCallWebhookRouter());

  // CRM calls through Vobiz: answer/status/recording webhooks, each signed by Vobiz.
  app.use('/vobiz', buildVobizWebhookRouter());

  // Razorpay webhook at /webhooks/razorpay. FIRST on /webhooks: it verifies an
  // HMAC over the raw body, which a JSON parser mounted earlier would consume.
  app.use('/webhooks', buildRazorpayWebhookRouter());

  // RazorpayX payout outcomes at /webhooks/razorpay-payouts (signed, reads its own raw
  // body): the only thing that can mark a withdrawal or a Send Money transfer paid.
  app.use('/webhooks', buildPayoutWebhookRouter());

  // ShipRocket tracking webhook at /webhooks/courier-updates (parses its own
  // JSON, verifies the Tech portal's x-api-key). ShipRocket refuses a URL that
  // names it, hence the neutral path.
  app.use('/webhooks', buildShiprocketWebhookRouter());

  // Google's OAuth redirect after an operator connects a Gmail mailbox in the
  // Tech portal. A browser navigation, so it lives here and not in GraphQL.
  app.use('/gmail', buildGmailOAuthRouter());

  // AI portal automation: where AiSensy posts each incoming WhatsApp message.
  app.use('/automation', buildAutomationRouter());

  // OpenWA gateway events (signed with the server's secret). See openwa.webhook.router.ts.
  app.use('/openwa', buildOpenWaRouter());

  // Marketing portal Reel Studio: Drive footage streamed to the player. No
  // session — the signed token in the path is the credential. See reel.router.ts.
  app.use('/reels', buildReelRouter());

  // Tech portal App Web Simulator: private recordings and videos, by signed link.
  app.use('/simulator', buildSimulatorRouter());

  // Clickstream session-replay chunks and screen-recording frames from the apps (consent + switches checked per upload).
  app.use('/clickstream', buildClickstreamRouter());

  // Marketing portal Video Generation: the GPU bridge's calls (its own secret),
  // and a shared video's file for its watch page (a signed link).
  app.use('/video-gen', buildVideoGenRouter());

  // LinkedIn / Meta / X / Google's OAuth redirect after a marketer connects a
  // social account in the Marketing portal. A browser navigation, like Gmail's.
  app.use('/social', buildSocialOAuthRouter());

  // Sign in with Apple's form_post for the Android app and native web, handed
  // back to the app with one redirect. Apple posts a form, so it lives here.
  app.use('/apple', buildAppleRelayRouter());
  // Truecaller's mobile-web flow posts the person's token here (Tech → Environment → Truecaller).
  app.use('/truecaller', buildTruecallerCallbackRouter());

  // Public developer REST API — approved venues + slot booking, x-api-key auth
  // (parses its own JSON, carries its own CORS for the Developers portal).
  app.use('/api/v1', buildVenueApiRouter());
  // Onboarding API (partner integrations): scoped API keys, per-integration switch and rate limit.
  app.use('/onboarding-api/v1', buildOnboardingApiRouter());

  // Marketing-campaign open pixel + tracked link redirects. Hit by mail
  // clients, so: public, no CORS, and never an error page.
  app.use('/t', buildCampaignTrackingRouter());

  // Short links. nginx rewrites duncit.com/<code> to /r/<code> here — see
  // deploy/nginx/duncit.com for the apex carve-out this depends on.
  app.use('/r', buildShortLinkRouter());

  // Website Campaigns and Website Occasions: what a page of a website shows now,
  // a landing page's card, and a signed preview. See wx.router.ts.
  app.use('/wx', buildWebsiteExperienceRouter());

  // Read-only telemetry JSON feeds (Tech portal's "Copy GET API"). No login by
  // design — the key in the query string is the whole gate, so treat a copied
  // URL as the password it is. See telemetry.router.ts.
  app.use('/telemetry', buildTelemetryFeedRouter());

  // The AI Library's read-only JSON feed (the AI portal's "Copy GET API").
  // Deliberately open: no login and no key. It publishes the platform's own
  // prompts, code ones included 2014 see prompt.router.ts for what that costs.
  app.use('/ai-prompts', buildAiPromptFeedRouter());
  // Public share links (AI portal /p/:token). The token is the gate; see
  // prompt.share.router.ts. Events are anonymous and carry no IP.
  app.use('/ai-prompts/share', buildAiPromptShareRouter());

  // Every portal table's "GET API": /table-api/<tableQueryName>, authorised by the
  // caller's personal token and run through Apollo as them. See tableApi.router.ts.
  app.use('/table-api', buildTableApiRouter({ apollo, typeDefs, resolvers }));

  // mcp.duncit.com: the MCP connectors (/mcp, /<portal>/mcp) and their OAuth
  // server. Only those paths enter it; every tool runs through Apollo as the
  // connected person. See microservices/mcp/README.md.
  app.use(buildMcpRouter({ apollo, typeDefsByModule, resolvers }));

  // Ask Duncit runs its tools through the same MCP pipeline as the person,
  // so it needs the Apollo server too; voice in/out is plain HTTP (binary).
  // See modules/ai/askDuncit.
  registerAskDuncitApollo(apollo);
  // The header search reads every console's own lists as the person, through the same Apollo server.
  registerGlobalSearchApollo(apollo);
  app.use('/ask-duncit', buildAskDuncitVoiceRouter());

  // Duncit Intel's binary routes: file upload/download, voice, GitHub webhook.
  app.use('/intel', buildIntelRouter());

  // Tech > Speech Intelligence > Live Test: the microphone, in pieces.
  app.use('/speech', buildSpeechLiveRouter());

  // Branded notice at the API root instead of Express's default "Cannot GET /".
  app.get('/', (_req, res) => res.type('html').send(LANDING_HTML));

  // Rich health report (status, version, uptime, memory, DB check). Always 200
  // while the process is up; powers the Docker healthcheck + the status page.
  app.get('/health', (_req, res) => res.json(buildHealth()));
  // Readiness for the deploy workflow: real pings with short timeouts, 503
  // while Mongo or the queue's Redis is down. See observability/readiness.ts.
  app.get('/health/ready', readinessHandler);

  // The deploy workflow's reports into the deployment ledger (Tech > Runtime
  // Health), behind a token derived from JWT_SECRET. See runtimeHealth.router.ts.
  app.use('/runtime-health', buildRuntimeHealthRouter());

  // Status-page probe: real HTTP status + TLS cert for the status.duncit.com
  // "Details" dialog (the static page can't read either client-side).
  // Browser uploads land here and go on to ImageKit on the private key — no
  // signature, because a browser cannot make one and the signed-from-the-browser
  // scheme fails outright when the two keys are not a pair.
  // Ahead of /upload: a meeting's recording, streamed to whoever holds its signed link.
  app.use(RECORDING_PATH, buildNotetakerRecordingRouter());
  app.use('/upload', buildUploadRouter());

  // Database backup archives. Unlike /app-builds there is no nginx location for
  // these — an archive is the whole database in one file, so the only way out
  // is this route, behind a signed link that names one backup and lives for
  // minutes. See dbBackup.router.ts.
  app.use('/db-backups', buildDbBackupRouter());
  app.use(POSTGRES_BACKUPS_PATH, buildPostgresBackupRouter());

  // The ticket PDF for a WhatsApp booking confirmation. AiSensy fetches a
  // document header from a URL on its own servers, so the file has to be
  // reachable with no session — behind a signed link that names one ticket and
  // lives for half an hour. See ticket.router.ts.
  app.use('/tickets', buildTicketRouter());

  // A venue booking's agreement PDF, one side's copy: WhatsApp fetches it from
  // AiSensy with no session, so the signed link is the credential (seven days).
  // See venueOffer.agreement.document.ts.
  app.use('/agreements', buildAgreementRouter());

  // The icons every email is drawn with. A mail client fetches them with no
  // session, so they are public; the folder holds nothing but those PNGs.
  app.use(EMAIL_ASSETS_PATH, buildEmailAssetsRouter());

  app.use('/status', buildStatusProbeRouter());

  // Structured log ingest for the frontend apps (@duncit/logs httpTransport).
  // Defensive + always 204; nginx adds CORS for server.duncit.com.
  //
  // The account, address and user agent come from `identityFromRequest`, never
  // from the body — the route is public, so a body could name anyone.
  app.post('/logs', express.json({ limit: '256kb' }), (req, res) => {
    ingestRemoteLog(req.body, identityFromRequest(req));
    res.status(204).end();
  });

  // Server-Sent Events stream for real-time notifications (?token= auth, the
  // same decode as the GraphQL context). See notification.stream.ts.
  app.get('/notifications/stream', notificationStreamHandler);

  // Last: a REST route that throws gets a logged, generic JSON answer instead
  // of Express's HTML stack page. Every route must be mounted above this.
  app.use(restErrorHandler);

  // Real-time: socket.io shares the http server with Apollo. One io instance,
  // each feature attaches its own handlers + rooms.
  initSocketServer(httpServer);
  attachChatHandlers();
  attachStaffChatHandlers();
  attachSimulatorHandlers();
  attachBouncerHandlers();
  attachSupportChatHandlers();
  attachVenueChatHandlers();
  attachCallHandlers();
  // Vobiz call audio (real-time AI calls, live transcription) on its own WebSocket path.
  attachCallStreamServer(httpServer);
  attachChallengeHandlers();
  // Venue Smart's live camera view, on its own namespace (a camera phone has only a device session).
  attachVenueLiveHandlers();
  attachLiveUsersHandlers();

  const port = Number(process.env.PORT || 2001);
  await new Promise<void>((resolve) => httpServer.listen({ port }, resolve));
  logs.server.info('bootstrap', 'listen', {
    msg: 'Server ready',
    url: `http://localhost:${port}/graphql`,
  });

  // Local dev: open a free ngrok tunnel so Twilio can reach the /twilio webhooks.
  if (process.env.NODE_ENV !== 'production') {
    await startNgrokTunnel(port);
  }
}

bootstrap().catch((err) => {
  logs.server.error('bootstrap', 'main', { error: err, msg: 'Fatal bootstrap error' });
  // Also to stderr: the structured logger ships to SigNoz only, so a server
  // that dies at boot would otherwise leave nothing in `docker logs`.
  console.error('Fatal bootstrap error', err);
  process.exit(1);
});
