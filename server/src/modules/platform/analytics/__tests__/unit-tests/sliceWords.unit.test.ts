/**
 * Every value a model can store must have words on the dashboard that charts
 * it: without them staff read the raw code. The console's copy files are the
 * list checked, so a status added to a model fails here until it is named.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { UserModel } from '@modules/access/user/user.model';
import { USER_PLATFORMS } from '@modules/access/user/user.activity';
import { GENDERS } from '@modules/access/user/user.constants';
import { USER_DATA_ISSUES } from '@modules/access/user/user.data-issues';
import { FULFILMENT_STATUSES } from '@modules/commerce/productOrder/productOrder.model';
import { CoinTransactionModel } from '@modules/finance/coin/coin.model';
import { PaymentReleaseModel } from '@modules/finance/finance/paymentRelease.model';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import { ATTENDANCE_METHODS } from '@modules/pods/ticket/ticket.model';
import { PodMemberModel } from '@modules/pods/podMember/podMember.model';
import { POD_AUDIT_RISKS } from '@modules/pods/podAudit/podAudit.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { VenueSlotModel } from '@modules/venues/venueSlot/venueSlot.model';
import { HostModel } from '@modules/venues/host/host.model';
import { CLUB_ADMIN_STATUSES } from '@modules/clubs/clubAdminProfile/clubAdminProfile.model';
import { JOURNEY_STEPS } from '@modules/crm/marketing/shortLinkClick.model';
import { WA_TEMPLATE_CATEGORIES } from '@modules/crm/marketing/waPricing.model';
import { EMAIL_LOG_SOURCES, EMAIL_LOG_STATUSES } from '@modules/content/emailLog/emailLog.model';
import { EMAIL_CATEGORIES } from '@services/email/email.provider';
import { WA_MESSAGE_STATUSES } from '@modules/platform/whatsapp/waMessageLog.model';
import { NotificationModel } from '@modules/engagement/notification/notification.model';
import { TICKET_SOURCES, TicketModel } from '@modules/support/ticket/ticket.model';
import { GRIEVANCE_SOURCES, GRIEVANCE_STATUSES } from '@modules/content/grievance/grievanceTicket.model';
import { REPORT_STATUSES, REPORT_TARGET_TYPES } from '@modules/content/report/contentReport.model';
import { POLICY_ACCEPTANCE_METHODS } from '@modules/content/policyAcceptance/policyAcceptance.model';
import { RATE_LIMIT_MODES } from '@modules/platform/rateLimit/rateLimit.types';
import { MONITORING_ACTIONS, MONITORING_RESULTS, MONITORING_STATUSES } from '@modules/ai/aiMonitoring/aiMonitoring.model';
import { APP_BUILD_APPS, AppBuildModel, PLAY_STORE_TRACKS } from '@modules/platform/appBuild/appBuild.model';
import { STATUS_REPORT_IMPACTS, STATUS_REPORT_STATUSES } from '@modules/platform/statusReport/statusReport.model';
import { E2eRunModel } from '@modules/platform/e2eRun/e2eRun.model';

const COPY_DIR = join(__dirname, '../../../../../../../portals/analytics/src/pages/entity-analytics');
const copyOf = (file: string) => readFileSync(join(COPY_DIR, file), 'utf8');

/** The keys one breakdown's `{ … }` names in a copy file. */
function wordsFor(file: string, breakdown: string): string[] {
  const block = new RegExp(`\\b${breakdown}: \\{([^}]*)\\}`).exec(copyOf(file))?.[1] ?? '';
  return block.split(',').map((entry) => entry.split(':')[0].replaceAll("'", '').trim());
}

/** A model path's own enum, the unset value left out. */
const enumOf = (schema: { path: (name: string) => { options: { enum?: unknown[] } } }, path: string) =>
  (schema.path(path).options.enum ?? []).filter((value) => value !== null).map(String);

const CASES: Array<[file: string, breakdown: string, stored: readonly string[]]> = [
  ['slice-copy.ts', 'sign_in_method', enumOf(UserModel.schema, 'auth.last_login_provider')],
  ['slice-copy.ts', 'user_platforms', USER_PLATFORMS],
  ['slice-copy.ts', 'user_gender', GENDERS],
  ['slice-copy.ts', 'user_data_issues', USER_DATA_ISSUES],
  ['slice-copy.ts', 'booking_source', enumOf(PodMemberModel.schema, 'source')],
  ['slice-copy.ts', 'store_orders_by_status', FULFILMENT_STATUSES],
  ['platform-copy/shop.ts', 'shop_fulfilment_status', FULFILMENT_STATUSES],
  ['platform-copy/venues.ts', 'ven_by_status', enumOf(VenueModel.schema, 'status')],
  ['platform-copy/venues.ts', 'ven_upcoming_slots', enumOf(VenueSlotModel.schema, 'status')],
  ['platform-copy/revenue.ts', 'fin_by_purpose', enumOf(PaymentModel.schema, 'target_type')],
  ['platform-copy/revenue.ts', 'fin_payout_split', enumOf(PaymentReleaseModel.schema, 'kind')],
  ['platform-copy/marketing.ts', 'mkt_click_funnel', JOURNEY_STEPS],
  ['platform-copy/communications.ts', 'com_emails_by_category', EMAIL_CATEGORIES],
  ['platform-copy/communications.ts', 'com_emails_by_source', EMAIL_LOG_SOURCES],
  ['platform-copy/communications.ts', 'com_whatsapp_by_category', WA_TEMPLATE_CATEGORIES],
  ['platform-copy/communications.ts', 'com_notifications_by_scope', enumOf(NotificationModel.schema, 'scope')],
  ['platform-copy/support.ts', 'sup_by_channel', TICKET_SOURCES],
  ['platform-copy/support.ts', 'sup_by_category', enumOf(TicketModel.schema, 'category')],
  ['platform-copy/support.ts', 'sup_by_status', enumOf(TicketModel.schema, 'status')],
  ['platform-copy/support.ts', 'sup_by_priority', enumOf(TicketModel.schema, 'priority')],
  ['platform-copy/legal.ts', 'leg_grievance_status', GRIEVANCE_STATUSES],
  ['platform-copy/legal.ts', 'leg_grievance_source', GRIEVANCE_SOURCES],
  ['platform-copy/legal.ts', 'leg_report_outcome', REPORT_STATUSES],
  ['platform-copy/legal.ts', 'leg_report_target', REPORT_TARGET_TYPES],
  ['platform-copy/logs.ts', 'log_rate_limit_status', RATE_LIMIT_MODES],
  ['platform-copy/logs.ts', 'log_ai_monitoring_status', MONITORING_STATUSES],
  ['platform-copy/logs.ts', 'log_email_status', EMAIL_LOG_STATUSES],
  ['platform-copy/logs.ts', 'log_whatsapp_status', WA_MESSAGE_STATUSES],
  ['platform-copy/logs.ts', 'log_payment_status', enumOf(PaymentModel.schema, 'status')],
  ['platform-copy/logs.ts', 'log_policy_status', POLICY_ACCEPTANCE_METHODS],
  ['platform-copy/logs.ts', 'log_pod_audit_status', POD_AUDIT_RISKS],
  ['platform-copy/ai-usage.ts', 'ai_scan_risk', MONITORING_RESULTS],
  ['platform-copy/ai-usage.ts', 'ai_scan_action', MONITORING_ACTIONS],
  ['platform-copy/app-releases.ts', 'app_builds_by_app', APP_BUILD_APPS],
  ['platform-copy/app-releases.ts', 'app_builds_by_platform', enumOf(AppBuildModel.schema, 'platform')],
  ['platform-copy/app-releases.ts', 'app_builds_by_trigger', enumOf(AppBuildModel.schema, 'trigger_source')],
  ['platform-copy/app-releases.ts', 'app_builds_by_env', enumOf(AppBuildModel.schema, 'app_env')],
  ['platform-copy/app-releases.ts', 'app_releases_by_track', [...PLAY_STORE_TRACKS, 'TESTFLIGHT', 'APP_STORE']],
  ['platform-copy/server.ts', 'srv_reports_by_impact', STATUS_REPORT_IMPACTS],
  ['platform-copy/server.ts', 'srv_reports_by_status', STATUS_REPORT_STATUSES],
  ['platform-copy/e2e.ts', 'e2e_status', enumOf(E2eRunModel.schema, 'status')],
  ['platform-copy/e2e.ts', 'e2e_trigger', enumOf(E2eRunModel.schema, 'trigger_source')],
];

describe('every stored value has words on its dashboard', () => {
  it.each(CASES)('%s — %s', (file, breakdown, stored) => {
    const words = new Set(wordsFor(file, breakdown));
    expect(stored.length).toBeGreaterThan(0);
    expect(stored.filter((value) => !words.has(value))).toEqual([]);
  });

  it('names every coin movement, given or taken', () => {
    const words = new Set([
      ...wordsFor('platform-copy/rewards.ts', 'rew_credit_sources'),
      ...wordsFor('platform-copy/rewards.ts', 'rew_debit_sources'),
    ]);
    expect(enumOf(CoinTransactionModel.schema, 'source').filter((source) => !words.has(source))).toEqual([]);
  });

  it('names every attendance method and review status the shared word lists carry', () => {
    const source = copyOf('slice-copy.ts');
    const named = (list: string) => new RegExp(`const ${list}[^=]*= \\{([^}]*)\\}`).exec(source)?.[1] ?? '';
    expect(ATTENDANCE_METHODS.filter((method) => !named('METHODS').includes(`${method}:`))).toEqual([]);
    const reviewed = [...enumOf(HostModel.schema, 'status'), ...CLUB_ADMIN_STATUSES].filter((status) => status !== 'DRAFT');
    expect(reviewed.filter((status) => !named('REVIEW').includes(`${status}:`))).toEqual([]);
  });
});
