/**
 * The `utils` package's demos. Each themed set lives in ./utils/ — the package
 * exports well over a hundred helpers, so one file per area keeps every set
 * readable on its own.
 */
import { brandAndLaunchDemos } from './utils/brand-and-launch';
import { podMoneyDemos } from './utils/pod-money';
import { participationAndAutoPodsDemos } from './utils/participation-and-auto-pods';
import { commPreferenceDemos } from './utils/comm-preference';
import { socialDemos } from './utils/social';
import { hostPodsDemos } from './utils/host-pods';
import { contactAndSignupDemos } from './utils/contact-and-signup';
import { recoveryAndMediaDemos } from './utils/recovery-and-media';
import { feedbackAndAttendanceDemos } from './utils/feedback-and-attendance';
import { insightsAndOrdersDemos } from './utils/insights-and-orders';
import { venuesDemos } from './utils/venues';
import { clubAdminDemos } from './utils/club-admin';
import { invitesAndClaimsDemos } from './utils/invites-and-claims';
import { privacyDemos } from './utils/privacy';
import { crashReportDemos } from './utils/crash-report';
import { cartReminderDemos } from './utils/cart-reminder';
import { fitScaleDemos } from './utils/fit-scale';
import { gigJobsDemos } from './utils/gig-jobs';
import { profileMenuDemos } from './utils/profile-menu';
import { tutorialsDemos } from './utils/tutorials';
import { videoPlayerDemos } from './utils/video-player';
import { chatRoomDemos } from './utils/chat-rooms';
import { venuePriceRulesDemos } from './utils/venue-price-rules';
import { venueBookingDemos } from './utils/venue-booking';
import { healthAppealDemos } from './utils/health-appeal';
import { askDuncitDemos } from './utils/ask-duncit';
import { venueKitDemos } from './utils/venue-kit';
import { strategicNearbyDemos } from './utils/strategic-nearby';
import { venueLiveDemos } from './utils/venue-live';
import { partnerMcpConnectDemos } from './utils/partner-mcp-connect';
import { venueSetupDemos } from './utils/venue-setup';
import { venuePlansDemos } from './utils/venue-plans';
import { screenScrollDemos } from './utils/screen-scroll';
import { hostVenueRequestDemos } from './utils/host-venue-requests';
import { productDomainsDemos } from './utils/product-domains';
import { brandSocialLinksDemos } from './utils/brand-social-links';
import { hrPayDemos } from './utils/hr-pay';
import { aiLimitsDemos } from './utils/ai-limits';
import { studioMenuDemos } from './utils/studio-menu';
import { studioAppsDemos } from './utils/studio-apps';
import { crmLeadFunnelDemos } from './utils/crm-lead-funnel';
import { crmLeadsDashboardDemos } from './utils/crm-leads-dashboard';
import { crmMyActivityDemos } from './utils/crm-my-activity';
import { externalSurveyRecordsDemos } from './utils/external-survey-records';
import { podViewersDemos } from './utils/pod-viewers';
import { venueSmartDemos } from './utils/venue-smart';
import { defineDemos } from '../types';

export default defineDemos('utils', [
  ...brandAndLaunchDemos,
  ...podMoneyDemos,
  ...participationAndAutoPodsDemos,
  ...commPreferenceDemos,
  ...socialDemos,
  ...hostPodsDemos,
  ...contactAndSignupDemos,
  ...recoveryAndMediaDemos,
  ...feedbackAndAttendanceDemos,
  ...insightsAndOrdersDemos,
  ...venuesDemos,
  ...clubAdminDemos,
  ...invitesAndClaimsDemos,
  ...privacyDemos,
  ...healthAppealDemos,
  ...crashReportDemos,
  ...cartReminderDemos,
  ...fitScaleDemos,
  ...gigJobsDemos,
  ...profileMenuDemos,
  ...tutorialsDemos,
  ...videoPlayerDemos,
  ...chatRoomDemos,
  ...venuePriceRulesDemos,
  ...venueBookingDemos,
  ...askDuncitDemos,
  ...venueKitDemos,
  ...strategicNearbyDemos,
  ...venueLiveDemos,
  ...venueSetupDemos,
  ...partnerMcpConnectDemos,
  ...venuePlansDemos,
  ...screenScrollDemos,
  ...hostVenueRequestDemos,
  ...productDomainsDemos,
  ...brandSocialLinksDemos,
  ...hrPayDemos,
  ...aiLimitsDemos,
  ...studioMenuDemos,
  ...studioAppsDemos,
  ...crmLeadFunnelDemos,
  ...crmLeadsDashboardDemos,
  ...crmMyActivityDemos,
  ...externalSurveyRecordsDemos,
  ...podViewersDemos,
  ...venueSmartDemos,
]);
