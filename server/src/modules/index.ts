import gql from 'graphql-tag';
import { userTypeDefs } from '@modules/access/user/user.schema';
import { userResolvers } from '@modules/access/user/user.resolver';
import { authTypeDefs } from '@modules/access/auth/auth.schema';
import { authResolvers } from '@modules/access/auth/auth.resolver';
import { profileTypeDefs } from '@modules/access/profile/profile.schema';
import { profileResolvers } from '@modules/access/profile/profile.resolver';
import { commPreferenceTypeDefs } from '@modules/access/commPreference/commPreference.schema';
import { commPreferenceResolvers } from '@modules/access/commPreference/commPreference.resolver';
import { privacyTypeDefs } from '@modules/access/privacy/privacy.schema';
import { privacyResolvers } from '@modules/access/privacy/privacy.resolver';
import { blockTypeDefs } from '@modules/access/block/block.schema';
import { blockResolvers } from '@modules/access/block/block.resolver';
import { contactChangeTypeDefs } from '@modules/access/contactChange/contactChange.schema';
import { contactChangeResolvers } from '@modules/access/contactChange/contactChange.resolver';
import { userRoleTypeDefs } from '@modules/access/role/role.schema';
import { userRoleResolvers } from '@modules/access/role/role.resolver';
import { userAuditTypeDefs } from '@modules/access/userAudit/userAudit.schema';
import { userAuditResolvers } from '@modules/access/userAudit/userAudit.resolver';
import { entityAuditTypeDefs } from '@modules/platform/entityAudit/entityAudit.schema';
import { entityAuditResolvers } from '@modules/platform/entityAudit/entityAudit.resolver';
import { accountDeletionTypeDefs, accountDeletionCronTypeDefs } from '@modules/access/accountDeletion/accountDeletion.schema';
import { accountDeletionResolvers } from '@modules/access/accountDeletion/accountDeletion.resolver';
import { verificationTypeDefs } from '@modules/access/verification/verification.schema';
import { verificationResolvers } from '@modules/access/verification/verification.resolver';
import { rbacTypeDefs } from '@modules/access/role/rbac.schema';
import { rbacResolvers } from '@modules/access/role/rbac.resolver';
import { settingsTypeDefs } from '@modules/platform/settings/settings.schema';
import { settingsResolvers } from '@modules/platform/settings/settings.resolver';
import { localizationTypeDefs } from '@modules/platform/localization/localization.schema';
import { localizationResolvers } from '@modules/platform/localization/localization.resolver';
import { rateLimitTypeDefs } from '@modules/platform/rateLimit/rateLimit.schema';
import { rateLimitResolvers } from '@modules/platform/rateLimit/rateLimit.resolver';
import { graphqlMonitorTypeDefs } from '@modules/platform/graphqlMonitor/graphqlMonitor.schema';
import { graphqlMonitorResolvers } from '@modules/platform/graphqlMonitor/graphqlMonitor.resolver';
import { telemetryTypeDefs } from '@modules/platform/telemetry/telemetry.schema';
import { telemetryResolvers } from '@modules/platform/telemetry/telemetry.resolver';
import { captchaTypeDefs } from '@modules/platform/captcha/captcha.schema';
import { captchaResolvers } from '@modules/platform/captcha/captcha.resolver';
import { statusReportTypeDefs } from '@modules/platform/statusReport/statusReport.schema';
import { statusReportResolvers } from '@modules/platform/statusReport/statusReport.resolver';
import { categoryTypeDefs } from '@modules/pods/category/category.schema';
import { categoryResolvers } from '@modules/pods/category/category.resolver';
import { locationTypeDefs } from '@modules/platform/location/location.schema';
import { locationResolvers } from '@modules/platform/location/location.resolver';
import { locationSubscriptionTypeDefs } from '@modules/platform/locationSubscription/locationSubscription.schema';
import { locationSubscriptionResolvers } from '@modules/platform/locationSubscription/locationSubscription.resolver';
import { clubTypeDefs } from '@modules/clubs/club/club.schema';
import { clubResolvers } from '@modules/clubs/club/club.resolver';
import { podTypeDefs } from '@modules/pods/pod/pod.schema';
import { podResolvers } from '@modules/pods/pod/pod.resolver';
import { regionTypeDefs } from '@modules/clubs/region/region.schema';
import { regionResolvers } from '@modules/clubs/region/region.resolver';
import { clubAdminTypeDefs } from '@modules/clubs/clubAdmin/clubAdmin.schema';
import { clubHostsTypeDefs } from '@modules/clubs/clubAdmin/hosts/clubHosts.schema';
import { clubAdminResolvers } from '@modules/clubs/clubAdmin/clubAdmin.resolver';
import { clubWhatsappTypeDefs } from '@modules/clubs/clubWhatsapp/clubWa.schema';
import { clubWhatsappResolvers } from '@modules/clubs/clubWhatsapp/clubWa.resolver';
import { waGroupsTypeDefs } from '@modules/crm/whatsapp/whatsapp.groups.schema';
import { waGroupsResolvers } from '@modules/crm/whatsapp/whatsapp.groups.resolver';
import { clubAdminProfileTypeDefs } from '@modules/clubs/clubAdminProfile/clubAdminProfile.schema';
import { clubAdminProfileResolvers } from '@modules/clubs/clubAdminProfile/clubAdminProfile.resolver';
import { notificationTypeDefs } from '@modules/engagement/notification/notification.schema';
import { notificationResolvers } from '@modules/engagement/notification/notification.resolver';
import { appPopupTypeDefs } from '@modules/engagement/appPopup/appPopup.schema';
import { appPopupResolvers } from '@modules/engagement/appPopup/appPopup.resolver';
import { officialStatusTypeDefs } from '@modules/engagement/officialStatus/officialStatus.schema';
import { officialStatusResolvers } from '@modules/engagement/officialStatus/officialStatus.resolver';
import { referralTypeDefs } from '@modules/engagement/referral/referral.schema';
import { referralResolvers } from '@modules/engagement/referral/referral.resolver';
import { referralAdminTypeDefs } from '@modules/engagement/referral/referral.admin.schema';
import { referralAdminResolvers } from '@modules/engagement/referral/referral.admin.resolver';
import { smartIncentiveTypeDefs } from '@modules/engagement/smartIncentive/smartIncentive.schema';
import { smartIncentiveResolvers } from '@modules/engagement/smartIncentive/smartIncentive.resolver';
import { smartIncentiveAdminTypeDefs } from '@modules/engagement/smartIncentive/smartIncentive.admin.schema';
import { smartIncentiveAdminResolvers } from '@modules/engagement/smartIncentive/smartIncentive.admin.resolver';
import { commissionOfferTypeDefs } from '@modules/engagement/commissionOffer/commissionOffer.schema';
import { commissionOfferResolvers } from '@modules/engagement/commissionOffer/commissionOffer.resolver';
import { commissionOfferAdminTypeDefs } from '@modules/engagement/commissionOffer/commissionOffer.admin.schema';
import { commissionOfferAdminResolvers } from '@modules/engagement/commissionOffer/commissionOffer.admin.resolver';
import { leaderboardTypeDefs } from '@modules/engagement/leaderboard/leaderboard.schema';
import { leaderboardResolvers } from '@modules/engagement/leaderboard/leaderboard.resolver';
import { membershipTypeDefs } from '@modules/engagement/membership/membership.schema';
import { membershipResolvers } from '@modules/engagement/membership/membership.resolver';
import { interviewTypeDefs } from '@modules/pods/interview/interview.schema';
import { interviewResolvers } from '@modules/pods/interview/interview.resolver';
import { faqTypeDefs } from '@modules/support/faq/faq.schema';
import { faqResolvers } from '@modules/support/faq/faq.resolver';
import { tutorialTypeDefs } from '@modules/support/tutorial/tutorial.schema';
import { tutorialResolvers } from '@modules/support/tutorial/tutorial.resolver';
import { financeTypeDefs } from '@modules/finance/finance/finance.schema';
import { financeResolvers } from '@modules/finance/finance/finance.resolver';
import { paymentTypeDefs } from '@modules/finance/payment/payment.schema';
import { paymentResolvers } from '@modules/finance/payment/payment.resolver';
import { failedPaymentTypeDefs } from '@modules/finance/failedPayment/failedPayment.schema';
import { failedPaymentResolvers } from '@modules/finance/failedPayment/failedPayment.resolver';
import { paymentTraceTypeDefs } from '@modules/finance/paymentTrace/paymentTrace.schema';
import { paymentTraceResolvers } from '@modules/finance/paymentTrace/paymentTrace.resolver';
import { productOrderTypeDefs } from '@modules/commerce/productOrder/productOrder.schema';
import { productOrderResolvers } from '@modules/commerce/productOrder/productOrder.resolver';
import { productCartTypeDefs } from '@modules/commerce/productCart/productCart.schema';
import { productCartResolvers } from '@modules/commerce/productCart/productCart.resolver';
import { podShopReturnTypeDefs } from '@modules/commerce/podShopReturn/podShopReturn.schema';
import { podShopReturnResolvers } from '@modules/commerce/podShopReturn/podShopReturn.resolver';
import { catalogDeletionTypeDefs } from '@modules/commerce/catalogDeletion/catalogDeletion.schema';
import { catalogDeletionResolvers } from '@modules/commerce/catalogDeletion/catalogDeletion.resolver';
import { storeTypeDefs } from '@modules/commerce/store/store.schema';
import { storeAdminTypeDefs } from '@modules/commerce/store/store.admin.schema';
import { storeResolvers } from '@modules/commerce/store/store.resolver';
import { storeAdminResolvers } from '@modules/commerce/store/store.admin.resolver';
import { storeShippingTypeDefs } from '@modules/commerce/store/store.shipping.schema';
import { storeShippingResolvers } from '@modules/commerce/store/store.shipping.resolver';
import { brandPickupLocationTypeDefs } from '@modules/venues/brandPickupLocation/brandPickupLocation.schema';
import { brandPickupLocationResolvers } from '@modules/venues/brandPickupLocation/brandPickupLocation.resolver';
import { couponTypeDefs } from '@modules/finance/coupon/coupon.schema';
import { couponResolvers } from '@modules/finance/coupon/coupon.resolver';
import { expenseTypeDefs } from '@modules/finance/expense/expense.schema';
import { expenseResolvers } from '@modules/finance/expense/expense.resolver';
import { podExpenseTypeDefs } from '@modules/finance/podExpense/podExpense.schema';
import { podExpenseResolvers } from '@modules/finance/podExpense/podExpense.resolver';
import { expenseOptionTypeDefs } from '@modules/finance/expenseOption/expenseOption.schema';
import { expenseOptionResolvers } from '@modules/finance/expenseOption/expenseOption.resolver';
import { employeeExpenseTypeDefs } from '@modules/finance/employeeExpense/employeeExpense.schema';
import { employeeExpenseResolvers } from '@modules/finance/employeeExpense/employeeExpense.resolver';
import { podCalculatorTypeDefs } from '@modules/finance/podCalculator/podCalculator.schema';
import { podCalculatorResolvers } from '@modules/finance/podCalculator/podCalculator.resolver';
import { walletTypeDefs } from '@modules/finance/wallet/wallet.schema';
import { walletResolvers } from '@modules/finance/wallet/wallet.resolver';
import { payoutTypeDefs } from '@modules/finance/payout/payout.schema';
import { payoutResolvers } from '@modules/finance/payout/payout.resolver';
import { coinTypeDefs } from '@modules/finance/coin/coin.schema';
import { coinResolvers } from '@modules/finance/coin/coin.resolver';
import { giftCardTypeDefs } from '@modules/finance/giftcard/giftcard.schema';
import { giftCardResolvers } from '@modules/finance/giftcard/giftcard.resolver';
import { physicalGiftCardTypeDefs } from '@modules/finance/physicalGiftCard/physicalGiftCard.schema';
import { physicalGiftCardResolvers } from '@modules/finance/physicalGiftCard/physicalGiftCard.resolver';
import { giftCardOrderTypeDefs } from '@modules/finance/giftcardOrder/giftCardOrder.schema';
import { giftCardOrderResolvers } from '@modules/finance/giftcardOrder/giftCardOrder.resolver';
import { founderTypeDefs } from '@modules/finance/founder/founder.schema';
import { founderResolvers } from '@modules/finance/founder/founder.resolver';
import { eventTicketTypeDefs } from '@modules/pods/ticket/ticket.schema';
import { eventTicketResolvers } from '@modules/pods/ticket/ticket.resolver';
import { podAttendanceTypeDefs } from '@modules/pods/ticket/attendance.schema';
import { podAttendanceResolvers } from '@modules/pods/ticket/attendance.resolver';
import { otpTypeDefs } from '@modules/platform/otp/otp.schema';
import { aiTypeDefs } from '@modules/ai/ai/ai.schema';
import { aiResolvers } from '@modules/ai/ai/ai.resolver';
import { askBotTypeDefs } from '@modules/ai/askBot/askBot.schema';
import { askBotResolvers } from '@modules/ai/askBot/askBot.resolver';
import { agentTypeDefs } from '@modules/ai/agent/agent.schema';
import { agentResolvers } from '@modules/ai/agent/agent.resolver';
import { askDuncitTypeDefs } from '@modules/ai/askDuncit/graphql/askDuncit.schema';
import { askDuncitResolvers } from '@modules/ai/askDuncit/graphql/askDuncit.resolver';
import { askDuncitAdminTypeDefs } from '@modules/ai/askDuncit/graphql/askDuncitAdmin.schema';
import { askDuncitAdminResolvers } from '@modules/ai/askDuncit/graphql/askDuncitAdmin.resolver';
import { intelTypeDefs } from '@modules/ai/intel/graphql/intel.schema';
import { intelResolvers } from '@modules/ai/intel/graphql/intel.resolver';
import { aiPromptTypeDefs } from '@modules/ai/prompt/prompt.schema';
import { aiPromptResolvers } from '@modules/ai/prompt/prompt.resolver';
import { aiPromptLibraryTypeDefs } from '@modules/ai/prompt/prompt.library.schema';
import { aiPromptLibraryResolvers } from '@modules/ai/prompt/prompt.library.resolver';
import { openAiUsageTypeDefs } from '@modules/ai/openaiUsage/openaiUsage.schema';
import { openAiUsageResolvers } from '@modules/ai/openaiUsage/openaiUsage.resolver';
import { speechTypeDefs } from '@modules/ai/speech/graphql/speech.schema';
import { speechResolvers } from '@modules/ai/speech/graphql/speech.resolver';
import { whisperTypeDefs } from '@modules/ai/speech/graphql/whisper.schema';
import { whisperResolvers } from '@modules/ai/speech/graphql/whisper.resolver';
import { openAiModelTypeDefs } from '@modules/ai/openaiModels/openaiModels.schema';
import { openAiModelResolvers } from '@modules/ai/openaiModels/openaiModels.resolver';
import { aiMonitoringTypeDefs } from '@modules/ai/aiMonitoring/aiMonitoring.schema';
import { aiMonitoringResolvers } from '@modules/ai/aiMonitoring/aiMonitoring.resolver';
import { aiFeatureTypeDefs } from '@modules/ai/aiFeature/aiFeature.schema';
import { aiFeatureResolvers } from '@modules/ai/aiFeature/aiFeature.resolver';
import { aiLimitsTypeDefs } from '@modules/ai/aiLimits/aiLimits.schema';
import { aiLimitsResolvers } from '@modules/ai/aiLimits/aiLimits.resolver';
import { workflowTypeDefs } from '@modules/ai/workflow/graphql/workflow.schema';
import { workflowResolvers } from '@modules/ai/workflow/graphql/workflow.resolver';
import { aiOverviewTypeDefs } from '@modules/ai/aiOverview/aiOverview.schema';
import { aiOverviewResolvers } from '@modules/ai/aiOverview/aiOverview.resolver';
import { automationTypeDefs } from '@modules/ai/automation/automation.schema';
import { automationResolvers } from '@modules/ai/automation/automation.resolver';
import { videoGenTypeDefs } from '@modules/ai/videoGen/videoGen.schema';
import { videoGenResolvers } from '@modules/ai/videoGen/videoGen.resolver';
import { reelTypeDefs } from '@modules/ai/reel/reel.schema';
import { reelResolvers } from '@modules/ai/reel/reel.resolver';
import { postTypeDefs } from '@modules/engagement/post/post.schema';
import { postResolvers } from '@modules/engagement/post/post.resolver';
import { policyTypeDefs } from '@modules/content/policy/policy.schema';
import { policyResolvers } from '@modules/content/policy/policy.resolver';
import { policyAcceptanceTypeDefs } from '@modules/content/policyAcceptance/policyAcceptance.schema';
import { policyAcceptanceResolvers } from '@modules/content/policyAcceptance/policyAcceptance.resolver';
import { contractTypeDefs } from '@modules/content/contract/contract.schema';
import { contractResolvers } from '@modules/content/contract/contract.resolver';
import { grievanceTypeDefs } from '@modules/content/grievance/grievance.schema';
import { grievanceResolvers } from '@modules/content/grievance/grievance.resolver';
import { reportTypeDefs } from '@modules/content/report/report.schema';
import { contentReportResolvers } from '@modules/content/report/report.resolver';
import { podIdeaTypeDefs } from '@modules/pods/podIdea/podIdea.schema';
import { podIdeaResolvers } from '@modules/pods/podIdea/podIdea.resolver';
import { uploadTypeDefs } from '@modules/platform/upload/upload.schema';
import { uploadResolvers } from '@modules/platform/upload/upload.resolver';
import { uploadSettingTypeDefs } from '@modules/platform/uploadSetting/uploadSetting.schema';
import { uploadSettingResolvers } from '@modules/platform/uploadSetting/uploadSetting.resolver';
import { uploadedFileTypeDefs } from '@modules/platform/uploadedFile/uploadedFile.schema';
import { uploadedFileResolvers } from '@modules/platform/uploadedFile/uploadedFile.resolver';
import { simulatorTypeDefs } from '@modules/platform/simulator/schema/simulator.schema';
import { simulatorStudioTypeDefs } from '@modules/platform/simulator/schema/simulatorStudio.schema';
import { simulatorAccountTypeDefs, simulatorVaultTypeDefs } from '@modules/platform/simulator/schema/simulatorVault.schema';
import { simulatorResolvers } from '@modules/platform/simulator/simulator.resolver';
import { simulatorStudioResolvers } from '@modules/platform/simulator/simulatorStudio.resolver';
import { simulatorAccountResolvers, simulatorVaultResolvers } from '@modules/platform/simulator/simulatorVault.resolver';
import { emailTemplateTypeDefs } from '@modules/content/emailTemplate/emailTemplate.schema';
import { emailTemplateResolvers } from '@modules/content/emailTemplate/emailTemplate.resolver';
import { emailFragmentTypeDefs } from '@modules/content/emailFragment/emailFragment.schema';
import { emailFragmentResolvers } from '@modules/content/emailFragment/emailFragment.resolver';
import { emailLogTypeDefs } from '@modules/content/emailLog/emailLog.schema';
import { emailLogResolvers } from '@modules/content/emailLog/emailLog.resolver';
import { mailPreferenceTypeDefs } from '@modules/content/mailPreference/mailPreference.schema';
import { mailPreferenceResolvers } from '@modules/content/mailPreference/mailPreference.resolver';
import { podMemberTypeDefs } from '@modules/pods/podMember/podMember.schema';
import { podAuditTypeDefs } from '@modules/pods/podAudit/podAudit.schema';
import { podAuditResolvers } from '@modules/pods/podAudit/podAudit.resolver';
import { podChangeRequestTypeDefs } from '@modules/pods/podChangeRequest/podChangeRequest.schema';
import { podChangeRequestResolvers } from '@modules/pods/podChangeRequest/podChangeRequest.resolver';
import { podHelpTypeDefs } from '@modules/pods/podHelp/podHelp.schema';
import { podHelpResolvers } from '@modules/pods/podHelp/podHelp.resolver';
import { clubSlotRequestTypeDefs } from '@modules/clubs/clubSlotRequest/clubSlotRequest.schema';
import { clubSlotRequestResolvers } from '@modules/clubs/clubSlotRequest/clubSlotRequest.resolver';
import { eventRequestTypeDefs } from '@modules/venues/eventRequest/eventRequest.schema';
import { eventRequestResolvers } from '@modules/venues/eventRequest/eventRequest.resolver';
import { podMemberResolvers } from '@modules/pods/podMember/podMember.resolver';
import { badgeTypeDefs } from '@modules/engagement/badge/badge.schema';
import { badgeResolvers } from '@modules/engagement/badge/badge.resolver';
import { gigJobTypeDefs } from '@modules/engagement/gigJob/gigJob.schema';
import { gigJobResolvers } from '@modules/engagement/gigJob/gigJob.resolver';
import { venueTypeDefs } from '@modules/venues/venue/venue.schema';
import { venueResolvers } from '@modules/venues/venue/venue.resolver';
import { hostTypeDefs } from '@modules/venues/host/host.schema';
import { hostResolvers } from '@modules/venues/host/host.resolver';
import { bannerKitTypeDefs } from '@modules/venues/bannerKit/bannerKit.schema';
import { bannerKitResolvers } from '@modules/venues/bannerKit/bannerKit.resolver';
import { publicPageTypeDefs } from '@modules/venues/publicPage/publicPage.schema';
import { publicPageResolvers } from '@modules/venues/publicPage/publicPage.resolver';
import { venueFoodTypeDefs } from '@modules/venues/venueFood/venueFood.schema';
import { venueFoodResolvers } from '@modules/venues/venueFood/venueFood.resolver';
import {
  chatTypeDefs,
  chatResolvers,
  staffChatTypeDefs,
  staffChatResolvers,
  supportChatTypeDefs,
  supportChatResolvers,
  venueChatTypeDefs,
  venueChatResolvers,
} from '@microservices/chat';
import { newsletterTypeDefs } from '@modules/crm/newsletter/newsletter.schema';
import { newsletterResolvers } from '@modules/crm/newsletter/newsletter.resolver';
import { contactTypeDefs } from '@modules/crm/contact/contact.schema';
import { contactResolvers } from '@modules/crm/contact/contact.resolver';
import { analyticsTypeDefs } from '@modules/platform/analytics/analytics.schema';
import { analyticsResolvers } from '@modules/platform/analytics/analytics.resolver';
import { entityAnalyticsTypeDefs } from '@modules/platform/analytics/entity/entityAnalytics.schema';
import { entityAnalyticsResolvers } from '@modules/platform/analytics/entity/entityAnalytics.resolver';
import { productAnalyticsTypeDefs } from '@modules/platform/analytics/product/product.schema';
import { productAnalyticsResolvers } from '@modules/platform/analytics/product/product.resolver';
import { analyticsAlertTypeDefs } from '@modules/platform/analytics/alerts/analyticsAlert.schema';
import { analyticsAlertResolvers } from '@modules/platform/analytics/alerts/analyticsAlert.resolver';
import { appInsightsTypeDefs } from '@modules/platform/analytics/appInsights/appInsights.schema';
import { appInsightsResolvers } from '@modules/platform/analytics/appInsights/appInsights.resolver';
import { analyticsMailTypeDefs } from '@modules/platform/analytics/mail/analyticsMail.schema';
import { analyticsMailResolvers } from '@modules/platform/analytics/mail/analyticsMail.resolver';
import { podPlanTypeDefs } from '@modules/pods/pod-plan/pod-plan.schema';
import { podPlanResolvers } from '@modules/pods/pod-plan/pod-plan.resolver';
import { podDraftTypeDefs } from '@modules/pods/pod-draft/pod-draft.schema';
import { podDraftResolvers } from '@modules/pods/pod-draft/pod-draft.resolver';
import { podSeriesTypeDefs } from '@modules/pods/podSeries/podSeries.schema';
import { podSeriesResolvers } from '@modules/pods/podSeries/podSeries.resolver';
import { venueRentalTypeDefs } from '@modules/venues/venueRental/venueRental.schema';
import { venueRentalResolvers } from '@modules/venues/venueRental/venueRental.resolver';
import { autoPodTypeDefs } from '@modules/pods/autoPod/autoPod.schema';
import { autoPodResolvers } from '@modules/pods/autoPod/autoPod.resolver';
import { podPendingViewTypeDefs } from '@modules/pods/podPendingView/podPendingView.schema';
import { podPendingViewResolvers } from '@modules/pods/podPendingView/podPendingView.resolver';
import { searchTypeDefs } from '@modules/pods/search/search.schema';
import { searchResolvers } from '@modules/pods/search/search.resolver';
import { whatsappTypeDefs } from '@modules/access/auth-whatsapp/auth-whatsapp.schema';
import { truecallerTypeDefs } from '@modules/access/auth-truecaller/truecaller.schema';
import { whatsappResolvers } from '@modules/access/auth-whatsapp/auth-whatsapp.resolver';
import { inventoryTypeDefs } from '@modules/venues/inventory/inventory.schema';
import { inventoryResolvers } from '@modules/venues/inventory/inventory.resolver';
import { productReviewTypeDefs } from '@modules/venues/productReview/productReview.schema';
import { productReviewResolvers } from '@modules/venues/productReview/productReview.resolver';
import { partnerDashboardTypeDefs } from '@modules/venues/partnerDashboard/partnerDashboard.schema';
import { partnerDashboardResolvers } from '@modules/venues/partnerDashboard/partnerDashboard.resolver';
import { websiteContentTypeDefs } from '@modules/content/websiteContent/websiteContent.schema';
import { websiteContentResolvers } from '@modules/content/websiteContent/websiteContent.resolver';
import { somethingForYouTypeDefs } from '@modules/content/somethingForYou/somethingForYou.schema';
import { somethingForYouResolvers } from '@modules/content/somethingForYou/somethingForYou.resolver';
import { jobApplicationTypeDefs } from '@modules/content/jobApplication/jobApplication.schema';
import { jobApplicationResolvers } from '@modules/content/jobApplication/jobApplication.resolver';
import { websiteNavTypeDefs } from '@modules/content/websiteNav/websiteNav.schema';
import { websiteNavResolvers } from '@modules/content/websiteNav/websiteNav.resolver';
import { websiteReelTypeDefs } from '@modules/content/websiteReel/websiteReel.schema';
import { websiteReelResolvers } from '@modules/content/websiteReel/websiteReel.resolver';
import { websiteEarnTypeDefs } from '@modules/content/websiteEarn/websiteEarn.schema';
import { websiteEarnResolvers } from '@modules/content/websiteEarn/websiteEarn.resolver';
import { cmsTypeDefs } from '@modules/content/cms/cms.schema';
import { cmsResolvers } from '@modules/content/cms/cms.resolver';
import { marketingTypeDefs } from '@modules/crm/marketing/marketing.schema';
import { marketingResolvers } from '@modules/crm/marketing/marketing.resolver';
import { crmAudienceTypeDefs } from '@modules/crm/marketing/crmAudience/crmAudience.schema';
import { crmAudienceResolvers } from '@modules/crm/marketing/crmAudience/crmAudience.resolver';
import { contactMapTypeDefs } from '@modules/crm/marketing/contactMap/contactMap.schema';
import { contactMapResolvers } from '@modules/crm/marketing/contactMap/contactMap.resolver';
import { campaignTypeDefs } from '@modules/crm/marketing/campaigns/campaign.schema';
import { campaignResolvers } from '@modules/crm/marketing/campaigns/campaign.resolver';
import { campaignAppTypeDefs } from '@modules/crm/marketing/campaigns/app/app.schema';
import { campaignAppResolvers } from '@modules/crm/marketing/campaigns/app/app.resolver';
import { campaignSocialTypeDefs } from '@modules/crm/marketing/campaigns/social/social.schema';
import { campaignSocialResolvers } from '@modules/crm/marketing/campaigns/social/social.resolver';
import { campaignWhatsappTypeDefs } from '@modules/crm/marketing/campaigns/whatsapp/whatsapp.campaign.schema';
import { campaignWhatsappResolvers } from '@modules/crm/marketing/campaigns/whatsapp/whatsapp.campaign.resolver';
import { shortLinkTypeDefs } from '@modules/crm/marketing/shortLink.schema';
import { shortLinkResolvers } from '@modules/crm/marketing/shortLink.resolver';
import { socialTypeDefs } from '@modules/crm/marketing/social/social.schema';
import { socialResolvers } from '@modules/crm/marketing/social/social.resolver';
import { socialPublishTypeDefs } from '@modules/crm/marketing/social/social.publish.schema';
import { socialPublishResolvers } from '@modules/crm/marketing/social/social.publish.resolver';
import { socialPostInsightsTypeDefs } from '@modules/crm/marketing/social/social.postInsights.schema';
import { socialPostInsightsResolvers } from '@modules/crm/marketing/social/social.postInsights.resolver';
import { socialInboxTypeDefs } from '@modules/crm/marketing/social/social.inbox.schema';
import { socialInboxResolvers } from '@modules/crm/marketing/social/social.inbox.resolver';
import { marketingAlertTypeDefs } from '@modules/crm/marketing/alerts/alert.schema';
import { marketingAlertResolvers } from '@modules/crm/marketing/alerts/alert.resolver';
import { socialChatTypeDefs } from '@modules/crm/marketing/social/social.chat.schema';
import { socialReplyTypeDefs } from '@modules/crm/marketing/social/social.reply.schema';
import { socialFollowerTypeDefs } from '@modules/crm/marketing/social/followers/follower.schema';
import { socialFollowerResolvers } from '@modules/crm/marketing/social/followers/follower.resolver';
import { socialChatResolvers } from '@modules/crm/marketing/social/social.chat.resolver';
import { igLeadTypeDefs } from '@modules/crm/marketing/igLeads/igLead.schema';
import { igLeadResolvers } from '@modules/crm/marketing/igLeads/igLead.resolver';
import { competitorTypeDefs } from '@modules/crm/marketing/competitors/competitor.schema';
import { competitorResolvers } from '@modules/crm/marketing/competitors/competitor.resolver';
import { socialIntelTypeDefs } from '@modules/crm/marketing/socialIntel/socialIntel.schema';
import { socialIntelResolvers } from '@modules/crm/marketing/socialIntel/socialIntel.resolver';
import { marketingLeadTypeDefs } from '@modules/crm/marketing/leads/marketingLead.schema';
import { marketingLeadResolvers } from '@modules/crm/marketing/leads/marketingLead.resolver';
import { outreachTypeDefs } from '@modules/crm/marketing/outreach/outreach.schema';
import { outreachResolvers } from '@modules/crm/marketing/outreach/outreach.resolver';
import { occasionTypeDefs } from '@modules/crm/marketing/occasions/occasion.schema';
import { occasionResolvers } from '@modules/crm/marketing/occasions/occasion.resolver';
import { websiteExperienceTypeDefs } from '@modules/crm/marketing/websiteExperience/shared/wx.schema';
import { websiteExperienceResolvers } from '@modules/crm/marketing/websiteExperience/shared/wx.resolver';
import { websiteCampaignTypeDefs } from '@modules/crm/marketing/websiteExperience/campaigns/wxCampaign.schema';
import { websiteCampaignResolvers } from '@modules/crm/marketing/websiteExperience/campaigns/wxCampaign.resolver';
import { websiteOccasionTypeDefs } from '@modules/crm/marketing/websiteExperience/occasions/wxOccasion.schema';
import { websiteOccasionResolvers } from '@modules/crm/marketing/websiteExperience/occasions/wxOccasion.resolver';
import { podPromoTypeDefs } from '@modules/crm/marketing/podPromo/podPromo.schema';
import { podPromoResolvers } from '@modules/crm/marketing/podPromo/podPromo.resolver';
import { mediaAssetTypeDefs } from '@modules/crm/marketing/mediaAsset/mediaAsset.schema';
import { mediaAssetResolvers } from '@modules/crm/marketing/mediaAsset/mediaAsset.resolver';
import { podBannerTypeDefs } from '@modules/crm/marketing/podBanner/podBanner.schema';
import { podBannerResolvers } from '@modules/crm/marketing/podBanner/podBanner.resolver';
import { marketingRunTypeDefs } from '@modules/crm/marketing/runs/marketingRun.schema';
import { marketingRunResolvers } from '@modules/crm/marketing/runs/marketingRun.resolver';
import { marketingAnalyticsTypeDefs } from '@modules/crm/marketing/analytics/marketingAnalytics.schema';
import { marketingAnalyticsResolvers } from '@modules/crm/marketing/analytics/marketingAnalytics.resolver';
import { marketingAgentTypeDefs } from '@modules/crm/marketing/agents/agent.schema';
import { marketingAgentResolvers } from '@modules/crm/marketing/agents/agent.resolver';
import { crmTypeDefs } from '@modules/crm/crm/crm.schema';
import { crmResolvers } from '@modules/crm/crm/crm.resolver';
import { commsProviderTypeDefs } from '@modules/crm/commsProvider/commsProvider.schema';
import { commsProviderResolvers } from '@modules/crm/commsProvider/commsProvider.resolver';
import { communicationLogTypeDefs } from '@modules/crm/communicationLog/communicationLog.schema';
import { communicationLogResolvers } from '@modules/crm/communicationLog/communicationLog.resolver';
import { crmCallTypeDefs } from '@modules/crm/call/call.schema';
import { crmCallResolvers } from '@modules/crm/call/call.resolver';
import { callPromptTypeDefs } from '@modules/crm/callPrompt/callPrompt.schema';
import { callPromptResolvers } from '@modules/crm/callPrompt/callPrompt.resolver';
import { emailVerificationTypeDefs } from '@modules/crm/emailVerification/emailVerification.schema';
import { emailVerificationResolvers } from '@modules/crm/emailVerification/emailVerification.resolver';
import { emailValidationTypeDefs } from '@modules/platform/emailValidation/emailValidation.schema';
import { emailValidationResolvers } from '@modules/platform/emailValidation/emailValidation.resolver';
import { serviceOfferedTypeDefs } from '@modules/crm/serviceOffered/serviceOffered.schema';
import { serviceOfferedResolvers } from '@modules/crm/serviceOffered/serviceOffered.resolver';
import { managedOptionTypeDefs } from '@modules/crm/managedOption/managedOption.schema';
import { managedOptionResolvers } from '@modules/crm/managedOption/managedOption.resolver';
import { websitePageTypeDefs } from '@modules/crm/websitePage/websitePage.schema';
import { websitePageResolvers } from '@modules/crm/websitePage/websitePage.resolver';
import { crmEmailTemplateTypeDefs } from '@modules/crm/emailTemplate/crmEmailTemplate.schema';
import { crmEmailTemplateResolvers } from '@modules/crm/emailTemplate/crmEmailTemplate.resolver';
import { reminderTypeDefs } from '@modules/crm/reminder/reminder.schema';
import { reminderResolvers } from '@modules/crm/reminder/reminder.resolver';
import { deviceCallTypeDefs } from '@modules/crm/deviceCall/deviceCall.schema';
import { deviceCallResolvers } from '@modules/crm/deviceCall/deviceCall.resolver';
import { leadAiTypeDefs } from '@modules/crm/leadAi/leadAi.schema';
import { leadAiResolvers } from '@modules/crm/leadAi/leadAi.resolver';
import { waLeadsTypeDefs } from '@modules/crm/whatsapp/whatsapp.schema';
import { waLeadsResolvers } from '@modules/crm/whatsapp/whatsapp.resolver';
import { waLeadOpsTypeDefs } from '@modules/crm/whatsapp/whatsapp.ops.schema';
import { waLeadOpsResolvers } from '@modules/crm/whatsapp/whatsapp.ops.resolver';
import { prospectLeadTypeDefs } from '@modules/crm/prospectLead/prospectLead.schema';
import { prospectLeadResolvers } from '@modules/crm/prospectLead/prospectLead.resolver';
import { leadQualityTypeDefs } from '@modules/crm/leadQuality/leadQuality.schema';
import { leadQualityResolvers } from '@modules/crm/leadQuality/leadQuality.resolver';
import { crmAppSettingsTypeDefs } from '@modules/crm/crmApp/crmAppSettings.schema';
import { crmAppSettingsResolvers } from '@modules/crm/crmApp/crmAppSettings.resolver';
import { leadResearchTypeDefs } from '@modules/crm/leadResearch/leadResearch.schema';
import { leadResearchResolvers } from '@modules/crm/leadResearch/leadResearch.resolver';
import { leadMediaTypeDefs } from '@modules/crm/leadMedia/leadMedia.schema';
import { leadMediaResolvers } from '@modules/crm/leadMedia/leadMedia.resolver';
import { leadMoveTypeDefs } from '@modules/crm/leadMove/leadMove.schema';
import { leadMoveResolvers } from '@modules/crm/leadMove/leadMove.resolver';
import { surveyTypeDefs } from '@modules/survey/survey.schema';
import { surveyResolvers } from '@modules/survey/survey.resolver';
import { meetingTypeDefs } from '@modules/survey/meeting.schema';
import { meetingResolvers } from '@modules/survey/meeting.resolver';
import { onboardingIntroTypeDefs } from '@modules/survey/onboardingIntro.schema';
import { onboardingIntroResolvers } from '@modules/survey/onboardingIntro.resolver';
import { leadSurveyTypeDefs } from '@modules/survey/leadSurvey.schema';
import { leadSurveyResolvers } from '@modules/survey/leadSurvey.resolver';
import { bouncerTypeDefs } from '@modules/support/bouncer/bouncer.schema';
import { bouncerResolvers } from '@modules/support/bouncer/bouncer.resolver';
import { feedbackTypeDefs } from '@modules/support/feedback/feedback.schema';
import { feedbackResolvers } from '@modules/support/feedback/feedback.resolver';
import { venueSlotTypeDefs } from '@modules/venues/venueSlot/venueSlot.schema';
import { venueSlotResolvers } from '@modules/venues/venueSlot/venueSlot.resolver';
import { venuePricingTypeDefs } from '@modules/venues/venuePricing/venuePricing.schema';
import { venuePricingResolvers } from '@modules/venues/venuePricing/venuePricing.resolver';
import { venueKitTypeDefs } from '@modules/venues/venueKit/venueKit.schema';
import { venueKitResolvers } from '@modules/venues/venueKit/venueKit.resolver';
import { venueOfferTypeDefs } from '@modules/venues/venueOffer/venueOffer.schema';
import { venueOfferResolvers } from '@modules/venues/venueOffer/venueOffer.resolver';
import { podVenueOfferResolvers } from '@modules/venues/venueOffer/venueOffer.podField';
import { podVenueOfferTypeDefs } from '@modules/venues/venueOffer/venueOfferPod.schema';
import { podPartnerRequestTypeDefs } from '@modules/venues/podPartnerRequest/podPartnerRequest.schema';
import { podPartnerRequestResolvers } from '@modules/venues/podPartnerRequest/podPartnerRequest.resolver';
import { slotTemplateTypeDefs } from '@modules/venues/slotTemplate/slotTemplate.schema';
import { slotTemplateResolvers } from '@modules/venues/slotTemplate/slotTemplate.resolver';
import { ecommBrandTypeDefs } from '@modules/venues/ecommBrand/ecommBrand.schema';
import { ecommBrandResolvers } from '@modules/venues/ecommBrand/ecommBrand.resolver';
import { gateResolvers, PRODUCT_VISIBILITY_FLAG } from '@modules/platform/settings/featureFlag.gate';
import { accountHealthTypeDefs } from '@modules/access/accountHealth/accountHealth.schema';
import { accountHealthResolvers } from '@modules/access/accountHealth/accountHealth.resolver';
import { healthAppealTypeDefs } from '@modules/access/accountHealth/healthAppeal.schema';
import { healthAppealResolvers } from '@modules/access/accountHealth/healthAppeal.resolver';
import { ticketTypeDefs } from '@modules/support/ticket/ticket.schema';
import { ticketResolvers } from '@modules/support/ticket/ticket.resolver';
import { legalDocumentTypeDefs } from '@modules/content/legalDocument/legalDocument.schema';
import { legalDocumentResolvers } from '@modules/content/legalDocument/legalDocument.resolver';
import { envEntryTypeDefs } from '@modules/platform/envEntry/envEntry.schema';
import { envEntryResolvers } from '@modules/platform/envEntry/envEntry.resolver';
import { appReleaseTypeDefs } from '@modules/platform/appRelease/appRelease.schema';
import { appReleaseResolvers } from '@modules/platform/appRelease/appRelease.resolver';
import { appBuildTypeDefs } from '@modules/platform/appBuild/appBuild.schema';
import { appBuildResolvers } from '@modules/platform/appBuild/appBuild.resolver';
import { storeListingTypeDefs } from '@modules/platform/appBuild/storeListing.schema';
import { storeListingResolvers } from '@modules/platform/appBuild/storeListing.resolver';
import { storeReleaseTypeDefs } from '@modules/platform/appBuild/storeRelease.schema';
import { storeReleaseResolvers } from '@modules/platform/appBuild/storeRelease.resolver';
import { mobileAppTypeDefs } from '@modules/platform/mobileApp/mobileApp.schema';
import { mobileAppResolvers } from '@modules/platform/mobileApp/mobileApp.resolver';
import { backgroundJobTypeDefs } from '@modules/platform/backgroundJob/backgroundJob.schema';
import { backgroundJobResolvers } from '@modules/platform/backgroundJob/backgroundJob.resolver';
import { tableChangeLogTypeDefs } from '@modules/platform/tableChangeLog/tableChangeLog.schema';
import { tableChangeLogResolvers } from '@modules/platform/tableChangeLog/tableChangeLog.resolver';
import { e2eRunTypeDefs } from '@modules/platform/e2eRun/e2eRun.schema';
import { e2eRunResolvers } from '@modules/platform/e2eRun/e2eRun.resolver';
import { e2eFlowTypeDefs } from '@modules/platform/e2eFlow/e2eFlow.schema';
import { e2eFlowResolvers } from '@modules/platform/e2eFlow/e2eFlow.resolver';
import { stressTestTypeDefs } from '@modules/platform/stressTest/stressTest.schema';
import { stressTestResolvers } from '@modules/platform/stressTest/stressTest.resolver';
import { testsOverviewTypeDefs } from '@modules/platform/testsOverview/testsOverview.schema';
import { testsOverviewResolvers } from '@modules/platform/testsOverview/testsOverview.resolver';
import { manualTestTypeDefs } from '@modules/platform/manualTest/manualTest.schema';
import { manualTestResolvers } from '@modules/platform/manualTest/manualTest.resolver';
import { unitTestRunTypeDefs } from '@modules/platform/unitTestRun/unitTestRun.schema';
import { unitTestRunResolvers } from '@modules/platform/unitTestRun/unitTestRun.resolver';
import { regressionReportTypeDefs } from '@modules/platform/regressionReport/regressionReport.schema';
import { regressionReportResolvers } from '@modules/platform/regressionReport/regressionReport.resolver';
import { portalModeTypeDefs } from '@modules/platform/portalMode/portalMode.schema';
import { portalModeResolvers } from '@modules/platform/portalMode/portalMode.resolver';
import { techTypeDefs } from '@modules/platform/tech/tech.schema';
import { techResolvers } from '@modules/platform/tech/tech.resolver';
import { packageUpdatesTypeDefs } from '@modules/platform/packageUpdates/packageUpdates.schema';
import { packageUpdatesResolvers } from '@modules/platform/packageUpdates/packageUpdates.resolver';
import { dataCloneTypeDefs } from '@modules/platform/dataClone/dataClone.schema';
import { dataCloneResolvers } from '@modules/platform/dataClone/dataClone.resolver';
import { dbBackupTypeDefs } from '@modules/platform/dbBackup/dbBackup.schema';
import { dbBackupResolvers } from '@modules/platform/dbBackup/dbBackup.resolver';
import { slackTypeDefs } from '@modules/platform/slack/slack.schema';
import { slackResolvers } from '@modules/platform/slack/slack.resolver';
import { msg91TypeDefs } from '@modules/platform/msg91/msg91.schema';
import { msg91Resolvers } from '@modules/platform/msg91/msg91.resolver';
import { dnsTypeDefs } from '@modules/platform/dns/dns.schema';
import { dnsResolvers } from '@modules/platform/dns/dns.resolver';
import { sslTypeDefs } from '@modules/platform/ssl/ssl.schema';
import { sslResolvers } from '@modules/platform/ssl/ssl.resolver';
import { portMapTypeDefs } from '@modules/platform/portMap/portMap.schema';
import { portMapResolvers } from '@modules/platform/portMap/portMap.resolver';
import { cloudflareTypeDefs } from '@modules/platform/cloudflare/cloudflare.schema';
import { cloudflareResolvers } from '@modules/platform/cloudflare/cloudflare.resolver';
import { googleAnalyticsTypeDefs } from '@modules/platform/googleAnalytics/googleAnalytics.schema';
import { googleAnalyticsResolvers } from '@modules/platform/googleAnalytics/googleAnalytics.resolver';
import { mailAutomationTypeDefs } from '@modules/platform/mailAutomation/mailAutomation.schema';
import { mailAutomationResolvers } from '@modules/platform/mailAutomation/mailAutomation.resolver';
import { aisensyTypeDefs } from '@modules/platform/aisensy/aisensy.schema';
import { aisensyResolvers } from '@modules/platform/aisensy/aisensy.resolver';
import { waAutomationTypeDefs } from '@modules/platform/whatsapp/whatsapp.schema';
import { waAutomationResolvers } from '@modules/platform/whatsapp/whatsapp.resolver';
import { waCampaignTypeDefs } from '@modules/crm/marketing/waCampaign.schema';
import { waCampaignResolvers } from '@modules/crm/marketing/waCampaign.resolver';
import { challengeTypeDefs } from '@modules/engagement/challenge/challenge.schema';
import { challengeResolvers } from '@modules/engagement/challenge/challenge.resolver';
import { challengeToolTypeDefs } from '@modules/engagement/challenge/tools/challengeTool.schema';
import { challengeToolResolvers } from '@modules/engagement/challenge/tools/challengeTool.resolver';
import { podChallengeTypeDefs } from '@modules/engagement/challenge/runtime/podChallenge.schema';
import { podChallengeResolvers } from '@modules/engagement/challenge/runtime/podChallenge.resolver';
import { podChallengeAdminTypeDefs, podChallengeAdminResolvers } from '@modules/engagement/challenge/runtime/podChallenge.admin.schema';
import { approvalTypeDefs } from '@modules/approval/approval.schema';
import { approvalResolvers } from '@modules/approval/approval.resolver';
import { moderationTypeDefs } from '@modules/moderation/moderation.schema';
import { moderationResolvers } from '@modules/moderation/moderation.resolver';
import { hostRequestTypeDefs } from '@modules/crm/hostRequest/hostRequest.schema';
import { hostRequestResolvers } from '@modules/crm/hostRequest/hostRequest.resolver';
import { apiKeyTypeDefs } from '@modules/platform/apiKey/apiKey.schema';
import { apiKeyResolvers } from '@modules/platform/apiKey/apiKey.resolver';
import { tableApiTypeDefs } from '@modules/platform/tableApi/tableApi.schema';
import { tableApiResolvers } from '@modules/platform/tableApi/tableApi.resolver';
import { adsTypeDefs } from '@modules/ads/ads.schema';
import { adsResolvers } from '@modules/ads/ads.resolver';
import { addressBookTypeDefs } from '@modules/access/addressBook/addressBook.schema';
import { addressBookResolvers } from '@modules/access/addressBook/addressBook.resolver';
import { contactsTypeDefs } from '@modules/access/contacts/contacts.schema';
import { contactsResolvers } from '@modules/access/contacts/contacts.resolver';
import { portalAccessTypeDefs } from '@modules/portals/portalAccess.schema';
import { portalAccessResolvers } from '@modules/portals/portalAccess.resolver';
import { portalSecurityTypeDefs } from '@modules/portals/portalSecurity/portalSecurity.schema';
import { portalSecurityResolvers } from '@modules/portals/portalSecurity/portalSecurity.resolver';
import { linkPreviewTypeDefs } from '@modules/platform/linkPreview/linkPreview.schema';
import { linkPreviewResolvers } from '@modules/platform/linkPreview/linkPreview.resolver';
import { teamStructureTypeDefs } from '@modules/hr/teamStructure/teamStructure.schema';
import { teamStructureResolvers } from '@modules/hr/teamStructure/teamStructure.resolver';
import { hrEmployeeTypeDefs, myHrEmployeeTypeDefs } from '@modules/hr/employee/employee.schema';
import { hrEmployeeResolvers } from '@modules/hr/employee/employee.resolver';
import { hrSettingsTypeDefs } from '@modules/hr/settings/hrSettings.schema';
import { hrSettingsResolvers } from '@modules/hr/settings/hrSettings.resolver';
import { hrLeaveTypeDefs, myHrLeaveTypeDefs } from '@modules/hr/leave/leave.schema';
import { hrLeaveResolvers } from '@modules/hr/leave/leave.resolver';
import { financePayrollTypeDefs, hrPayrollTypeDefs, myPayrollTypeDefs } from '@modules/hr/payroll/payroll.schema';
import { hrPayrollResolvers } from '@modules/hr/payroll/payroll.resolver';
import { hrBankRequestTypeDefs, myBankRequestTypeDefs } from '@modules/hr/bankRequest/bankRequest.schema';
import { hrBankRequestResolvers } from '@modules/hr/bankRequest/bankRequest.resolver';
import { myHrCalendarTypeDefs } from '@modules/hr/calendar/calendar.schema';
import { myHrCalendarResolvers } from '@modules/hr/calendar/calendar.resolver';
import { dashboardLayoutTypeDefs } from '@modules/platform/dashboardLayout/dashboardLayout.schema';
import { dashboardLayoutResolvers } from '@modules/platform/dashboardLayout/dashboardLayout.resolver';
import { growthCalculationTypeDefs } from '@modules/targets/growthCalculation/growthCalculation.schema';
import { growthCalculationResolvers } from '@modules/targets/growthCalculation/growthCalculation.resolver';
import { employeeTargetTypeDefs, myEmployeeTargetTypeDefs } from '@modules/targets/employeeTarget/employeeTarget.schema';
import { employeeTargetResolvers } from '@modules/targets/employeeTarget/employeeTarget.resolver';
import { targetsDashboardTypeDefs } from '@modules/targets/dashboard/targetsDashboard.schema';
import { targetsDashboardResolvers } from '@modules/targets/dashboard/targetsDashboard.resolver';
import { shellStateTypeDefs } from '@modules/platform/shellState/shellState.schema';
import { shellStateResolvers } from '@modules/platform/shellState/shellState.resolver';
import { mcpTypeDefs } from '@microservices/mcp/graphql/mcp.schema';
import { mcpResolvers } from '@microservices/mcp/graphql/mcp.resolver';
import { tableQueryTypeDefs } from './table-query.schema';

const rootTypeDefs = gql`
  type Query {
    _ping: String!
  }
  type Mutation {
    _noop: Boolean
  }
`;

const rootResolvers = {
  Query: { _ping: () => 'pong' },
  Mutation: { _noop: () => true },
};


/**
 * Every module's SDL, keyed by its export name. The MCP catalog reads the key to
 * file each Query/Mutation field under a category; everything else takes the
 * plain list below, in this same order.
 */
export const typeDefsByModule = {rootTypeDefs, tableQueryTypeDefs, userTypeDefs, userAuditTypeDefs, entityAuditTypeDefs, accountDeletionTypeDefs, accountDeletionCronTypeDefs, authTypeDefs, profileTypeDefs, commPreferenceTypeDefs, privacyTypeDefs, blockTypeDefs, contactChangeTypeDefs, userRoleTypeDefs, verificationTypeDefs, rbacTypeDefs, settingsTypeDefs, localizationTypeDefs, telemetryTypeDefs, rateLimitTypeDefs, graphqlMonitorTypeDefs, captchaTypeDefs, statusReportTypeDefs, categoryTypeDefs, locationTypeDefs, locationSubscriptionTypeDefs, clubTypeDefs, podTypeDefs, clubAdminTypeDefs, clubHostsTypeDefs, clubWhatsappTypeDefs, regionTypeDefs, clubAdminProfileTypeDefs, notificationTypeDefs, appPopupTypeDefs, officialStatusTypeDefs, referralTypeDefs, referralAdminTypeDefs, smartIncentiveTypeDefs, smartIncentiveAdminTypeDefs, commissionOfferTypeDefs, commissionOfferAdminTypeDefs, leaderboardTypeDefs, membershipTypeDefs, interviewTypeDefs, faqTypeDefs, tutorialTypeDefs, financeTypeDefs, paymentTypeDefs, failedPaymentTypeDefs, paymentTraceTypeDefs, couponTypeDefs, expenseTypeDefs, expenseOptionTypeDefs, podExpenseTypeDefs, employeeExpenseTypeDefs, podCalculatorTypeDefs, walletTypeDefs, payoutTypeDefs, coinTypeDefs, giftCardTypeDefs, physicalGiftCardTypeDefs, giftCardOrderTypeDefs, founderTypeDefs, eventTicketTypeDefs, otpTypeDefs, podAttendanceTypeDefs, aiTypeDefs, askBotTypeDefs, agentTypeDefs, askDuncitTypeDefs, askDuncitAdminTypeDefs, intelTypeDefs, aiPromptTypeDefs, aiPromptLibraryTypeDefs, openAiUsageTypeDefs, openAiModelTypeDefs, speechTypeDefs, whisperTypeDefs, aiFeatureTypeDefs, aiLimitsTypeDefs, aiOverviewTypeDefs, aiMonitoringTypeDefs, automationTypeDefs, workflowTypeDefs, reelTypeDefs, postTypeDefs, policyTypeDefs, policyAcceptanceTypeDefs, podIdeaTypeDefs, uploadTypeDefs, uploadSettingTypeDefs, uploadedFileTypeDefs, emailFragmentTypeDefs, emailLogTypeDefs, mailPreferenceTypeDefs, emailTemplateTypeDefs, podMemberTypeDefs, podAuditTypeDefs, podChangeRequestTypeDefs, podHelpTypeDefs, clubSlotRequestTypeDefs, eventRequestTypeDefs, badgeTypeDefs, gigJobTypeDefs, venueTypeDefs, hostTypeDefs, bannerKitTypeDefs, publicPageTypeDefs, venueFoodTypeDefs, chatTypeDefs, staffChatTypeDefs, newsletterTypeDefs, contactTypeDefs, analyticsTypeDefs, entityAnalyticsTypeDefs, productAnalyticsTypeDefs, analyticsMailTypeDefs, analyticsAlertTypeDefs, appInsightsTypeDefs, podPlanTypeDefs, podDraftTypeDefs, podSeriesTypeDefs, venueRentalTypeDefs, autoPodTypeDefs, podPendingViewTypeDefs, searchTypeDefs, whatsappTypeDefs, truecallerTypeDefs, inventoryTypeDefs, productReviewTypeDefs, partnerDashboardTypeDefs, websiteContentTypeDefs, somethingForYouTypeDefs, jobApplicationTypeDefs, websiteNavTypeDefs, websiteReelTypeDefs, websiteEarnTypeDefs, cmsTypeDefs, marketingTypeDefs, crmAudienceTypeDefs, contactMapTypeDefs, campaignTypeDefs, campaignAppTypeDefs, campaignSocialTypeDefs, campaignWhatsappTypeDefs, shortLinkTypeDefs, socialTypeDefs, socialPublishTypeDefs, socialPostInsightsTypeDefs, socialInboxTypeDefs, socialChatTypeDefs, socialReplyTypeDefs, socialFollowerTypeDefs, marketingAlertTypeDefs, igLeadTypeDefs, competitorTypeDefs, socialIntelTypeDefs, marketingLeadTypeDefs, outreachTypeDefs, occasionTypeDefs, websiteExperienceTypeDefs, websiteCampaignTypeDefs, websiteOccasionTypeDefs, podPromoTypeDefs, mediaAssetTypeDefs, podBannerTypeDefs, marketingRunTypeDefs, marketingAnalyticsTypeDefs, marketingAgentTypeDefs, crmTypeDefs, commsProviderTypeDefs, communicationLogTypeDefs, crmCallTypeDefs, callPromptTypeDefs, emailVerificationTypeDefs, emailValidationTypeDefs, serviceOfferedTypeDefs, managedOptionTypeDefs, websitePageTypeDefs, crmEmailTemplateTypeDefs, reminderTypeDefs, deviceCallTypeDefs, leadAiTypeDefs, waLeadsTypeDefs, waLeadOpsTypeDefs, waGroupsTypeDefs, prospectLeadTypeDefs, leadQualityTypeDefs, crmAppSettingsTypeDefs, leadResearchTypeDefs, leadMediaTypeDefs, leadMoveTypeDefs, surveyTypeDefs, meetingTypeDefs, onboardingIntroTypeDefs, leadSurveyTypeDefs, bouncerTypeDefs, feedbackTypeDefs, venueSlotTypeDefs, venuePricingTypeDefs, venueOfferTypeDefs, venueKitTypeDefs, podVenueOfferTypeDefs, podPartnerRequestTypeDefs, slotTemplateTypeDefs, accountHealthTypeDefs, healthAppealTypeDefs, ticketTypeDefs, supportChatTypeDefs, venueChatTypeDefs, legalDocumentTypeDefs, contractTypeDefs, grievanceTypeDefs, reportTypeDefs, envEntryTypeDefs, portalModeTypeDefs, techTypeDefs, packageUpdatesTypeDefs, dataCloneTypeDefs, dbBackupTypeDefs, slackTypeDefs, msg91TypeDefs, dnsTypeDefs, sslTypeDefs, portMapTypeDefs, cloudflareTypeDefs, googleAnalyticsTypeDefs, mailAutomationTypeDefs, aisensyTypeDefs, waAutomationTypeDefs, waCampaignTypeDefs, challengeTypeDefs, challengeToolTypeDefs, podChallengeTypeDefs, podChallengeAdminTypeDefs, ecommBrandTypeDefs, approvalTypeDefs, moderationTypeDefs, hostRequestTypeDefs, productOrderTypeDefs, productCartTypeDefs, podShopReturnTypeDefs, catalogDeletionTypeDefs, brandPickupLocationTypeDefs, apiKeyTypeDefs, tableApiTypeDefs, adsTypeDefs, appReleaseTypeDefs, appBuildTypeDefs, storeListingTypeDefs, storeReleaseTypeDefs, mobileAppTypeDefs, backgroundJobTypeDefs, tableChangeLogTypeDefs, e2eRunTypeDefs, e2eFlowTypeDefs, stressTestTypeDefs, testsOverviewTypeDefs, manualTestTypeDefs, unitTestRunTypeDefs, regressionReportTypeDefs, addressBookTypeDefs, contactsTypeDefs, portalAccessTypeDefs, portalSecurityTypeDefs, linkPreviewTypeDefs, dashboardLayoutTypeDefs, growthCalculationTypeDefs, employeeTargetTypeDefs, myEmployeeTargetTypeDefs, targetsDashboardTypeDefs, teamStructureTypeDefs, hrEmployeeTypeDefs, myHrEmployeeTypeDefs, hrSettingsTypeDefs, hrLeaveTypeDefs, myHrLeaveTypeDefs, hrPayrollTypeDefs, financePayrollTypeDefs, myPayrollTypeDefs, hrBankRequestTypeDefs, myBankRequestTypeDefs, myHrCalendarTypeDefs, shellStateTypeDefs, storeTypeDefs, storeAdminTypeDefs, storeShippingTypeDefs, mcpTypeDefs, simulatorTypeDefs, simulatorStudioTypeDefs, simulatorAccountTypeDefs, simulatorVaultTypeDefs, videoGenTypeDefs};

export const typeDefs = Object.values(typeDefsByModule);

/**
 * Product reads a NON-product surface asks for, which answer with an empty
 * list rather than a refusal while the flag is off.
 *
 * Every pod editor — mWeb Create a Pod, the native stepper, the Partners
 * console and the Club Admin's — reads availablePodProducts in the SAME
 * document as its clubs, venues, locations and host profile. The field is
 * non-null, so a refusal there does not fail one field: it nulls the whole
 * query root and the editor cannot open at all. The picker is already hidden
 * behind the flag on the client, so an empty list renders nothing while every
 * product write stays refused.
 */
const PRODUCT_OPEN_LOOKUPS = ['availablePodProducts'] as const;

/**
 * Puts a product module behind the one system flag that owns every product
 * surface — the catalogue, product reviews, e-commerce brands, their ShipRocket
 * pickup warehouses and product orders. With the flag off their Query/Mutation
 * fields refuse, so a hidden button in an app is no longer the only thing
 * between a switched-off feature and a typed-in operation.
 *
 * Only the GraphQL entry points are gated: an order already paid for still
 * settles and a ShipRocket webhook still lands, because neither arrives here.
 */
const products = <T extends object>(map: T): T =>
  gateResolvers(map, PRODUCT_VISIBILITY_FLAG, { emptyList: PRODUCT_OPEN_LOOKUPS });

/** The payment module's product-only operations. The pod-ticket ones beside
 * them are untouched — a pod is still bookable with the shop switched off. */
const PRODUCT_PAYMENT_OPERATIONS = [
  'productShippingQuote',
  'dummyProductCheckout',
  'createRazorpayProductOrder',
] as const;

export const resolvers = [rootResolvers, userResolvers, userAuditResolvers, entityAuditResolvers, accountDeletionResolvers, authResolvers, profileResolvers, commPreferenceResolvers, privacyResolvers, blockResolvers, contactChangeResolvers, userRoleResolvers, verificationResolvers, rbacResolvers, settingsResolvers, localizationResolvers, telemetryResolvers, rateLimitResolvers, graphqlMonitorResolvers, captchaResolvers, statusReportResolvers, categoryResolvers, locationResolvers, locationSubscriptionResolvers, clubResolvers, podResolvers, clubAdminResolvers, clubWhatsappResolvers, regionResolvers, clubAdminProfileResolvers, notificationResolvers, appPopupResolvers, officialStatusResolvers, referralResolvers, referralAdminResolvers, smartIncentiveResolvers, smartIncentiveAdminResolvers, commissionOfferResolvers, commissionOfferAdminResolvers, leaderboardResolvers, membershipResolvers, interviewResolvers, faqResolvers, tutorialResolvers, financeResolvers, gateResolvers(paymentResolvers, PRODUCT_VISIBILITY_FLAG, { fields: PRODUCT_PAYMENT_OPERATIONS }), failedPaymentResolvers, paymentTraceResolvers, couponResolvers, expenseResolvers, expenseOptionResolvers, podExpenseResolvers, employeeExpenseResolvers, podCalculatorResolvers, walletResolvers, payoutResolvers, coinResolvers, giftCardResolvers, physicalGiftCardResolvers, giftCardOrderResolvers, founderResolvers, eventTicketResolvers, podAttendanceResolvers, aiResolvers, askBotResolvers, agentResolvers, askDuncitResolvers, askDuncitAdminResolvers, intelResolvers, aiPromptResolvers, aiPromptLibraryResolvers, openAiUsageResolvers, openAiModelResolvers, speechResolvers, whisperResolvers, aiFeatureResolvers, aiLimitsResolvers, aiOverviewResolvers, aiMonitoringResolvers, automationResolvers, workflowResolvers, reelResolvers, postResolvers, policyResolvers, policyAcceptanceResolvers, podIdeaResolvers, uploadResolvers, uploadSettingResolvers, uploadedFileResolvers, emailFragmentResolvers, emailLogResolvers, mailPreferenceResolvers, emailTemplateResolvers, podMemberResolvers, podAuditResolvers, podChangeRequestResolvers, podHelpResolvers, clubSlotRequestResolvers, eventRequestResolvers, badgeResolvers, gigJobResolvers, venueResolvers, hostResolvers, bannerKitResolvers, publicPageResolvers, venueFoodResolvers, chatResolvers, staffChatResolvers, newsletterResolvers, contactResolvers, analyticsResolvers, entityAnalyticsResolvers, productAnalyticsResolvers, analyticsMailResolvers, analyticsAlertResolvers, appInsightsResolvers, podPlanResolvers, podDraftResolvers, podSeriesResolvers, venueRentalResolvers, autoPodResolvers, podPendingViewResolvers, searchResolvers, whatsappResolvers, products(inventoryResolvers), products(productReviewResolvers), partnerDashboardResolvers, websiteContentResolvers, somethingForYouResolvers, jobApplicationResolvers, websiteNavResolvers, websiteReelResolvers, websiteEarnResolvers, cmsResolvers, marketingResolvers, crmAudienceResolvers, contactMapResolvers, campaignResolvers, campaignAppResolvers, campaignSocialResolvers, campaignWhatsappResolvers, shortLinkResolvers, socialResolvers, socialPublishResolvers, socialPostInsightsResolvers, socialInboxResolvers, socialChatResolvers, socialFollowerResolvers, marketingAlertResolvers, igLeadResolvers, competitorResolvers, socialIntelResolvers, marketingLeadResolvers, outreachResolvers, occasionResolvers, websiteExperienceResolvers, websiteCampaignResolvers, websiteOccasionResolvers, podPromoResolvers, mediaAssetResolvers, podBannerResolvers, marketingRunResolvers, marketingAnalyticsResolvers, marketingAgentResolvers, crmResolvers, commsProviderResolvers, communicationLogResolvers, crmCallResolvers, callPromptResolvers, emailVerificationResolvers, emailValidationResolvers, serviceOfferedResolvers, managedOptionResolvers, websitePageResolvers, crmEmailTemplateResolvers, reminderResolvers, deviceCallResolvers, leadAiResolvers, waLeadsResolvers, waLeadOpsResolvers, waGroupsResolvers, prospectLeadResolvers, leadQualityResolvers, crmAppSettingsResolvers, leadResearchResolvers, leadMediaResolvers, leadMoveResolvers, surveyResolvers, meetingResolvers, onboardingIntroResolvers, leadSurveyResolvers, bouncerResolvers, feedbackResolvers, venueSlotResolvers, venuePricingResolvers, venueOfferResolvers, venueKitResolvers, podVenueOfferResolvers, podPartnerRequestResolvers, slotTemplateResolvers, accountHealthResolvers, healthAppealResolvers, ticketResolvers, supportChatResolvers, venueChatResolvers, legalDocumentResolvers, contractResolvers, grievanceResolvers, contentReportResolvers, envEntryResolvers, portalModeResolvers, techResolvers, packageUpdatesResolvers, dataCloneResolvers, dbBackupResolvers, slackResolvers, msg91Resolvers, dnsResolvers, sslResolvers, portMapResolvers, cloudflareResolvers, googleAnalyticsResolvers, mailAutomationResolvers, aisensyResolvers, waAutomationResolvers, waCampaignResolvers, challengeResolvers, challengeToolResolvers, podChallengeResolvers, podChallengeAdminResolvers, products(ecommBrandResolvers), approvalResolvers, moderationResolvers, hostRequestResolvers, products(productOrderResolvers), products(productCartResolvers), products(podShopReturnResolvers), products(catalogDeletionResolvers),products(brandPickupLocationResolvers), apiKeyResolvers, tableApiResolvers, adsResolvers, appReleaseResolvers, appBuildResolvers, storeListingResolvers, storeReleaseResolvers, mobileAppResolvers, backgroundJobResolvers, tableChangeLogResolvers, e2eRunResolvers, e2eFlowResolvers, stressTestResolvers, testsOverviewResolvers, manualTestResolvers, unitTestRunResolvers, regressionReportResolvers, addressBookResolvers, contactsResolvers, portalAccessResolvers, portalSecurityResolvers, linkPreviewResolvers, dashboardLayoutResolvers, growthCalculationResolvers, employeeTargetResolvers, targetsDashboardResolvers, teamStructureResolvers, hrEmployeeResolvers, hrSettingsResolvers, hrLeaveResolvers, hrPayrollResolvers, hrBankRequestResolvers, myHrCalendarResolvers, shellStateResolvers, storeResolvers, storeAdminResolvers, storeShippingResolvers, mcpResolvers, simulatorResolvers, simulatorStudioResolvers, simulatorAccountResolvers, simulatorVaultResolvers, videoGenResolvers];
