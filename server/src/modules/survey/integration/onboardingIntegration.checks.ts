import { GraphQLError } from 'graphql';
import { AutomationFlowModel } from '@modules/ai/automation/automation.model';
import { validateGraph } from '@modules/ai/automation/automation.graph';
import { connectedAccounts } from '@modules/crm/whatsapp/whatsapp.accounts';
import { SURVEY_KINDS } from '../survey.model';
import { endpointById, ONBOARDING_API_CATALOGUE } from './onboardingApi.catalog';
import { ONBOARDING_API_HANDLERS, type ApiArgs } from './onboardingApi.handlers';
import { channelSettings } from './onboardingChannels';
import { onboardingEngine } from './onboardingEngine';
import { OnboardingCallbackHookModel, OnboardingDeliveryModel, OnboardingIntegrationModel } from './onboardingIntegration.model';
import { logIntegration, maskForLog, newCorrelationId } from './onboardingLog';

/**
 * Health, validation and safe tests for Onboarding › Settings › APIs &
 * Integrations. Every check reads the live settings — nothing here is cached —
 * and a test runs only a read-only endpoint: it never books, cancels or emails.
 */

export type CheckStatus = 'PASS' | 'WARN' | 'FAIL';

export interface IntegrationCheck {
  /** Stable key the portals localise by; `message` is the server's own wording as a fallback. */
  key: string;
  status: CheckStatus;
  message: string;
  detail: string;
}

export interface ApiTestResult {
  endpoint_id: string;
  ok: boolean;
  duration_ms: number;
  correlation_id: string;
  response: string;
  error: string;
}

const check = (key: string, status: CheckStatus, message: string, detail = ''): IntegrationCheck => ({ key, status, message, detail });
const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** The flows that use onboarding steps: an OpenWA bot with at least one `onboarding_action` node. */
async function onboardingFlows() {
  return AutomationFlowModel.find({ channel: 'WHATSAPP', provider: 'OPENWA', 'nodes.kind': 'onboarding_action' })
    .select('name status channel provider nodes edges numbers test_mode test_numbers')
    .lean();
}

async function availabilityChecks(): Promise<IntegrationCheck[]> {
  const counts = await Promise.all(SURVEY_KINDS.map(async (kind) => ({ kind, dates: (await onboardingEngine.dates(kind)).length })));
  const empty = counts.filter((row) => row.dates === 0).map((row) => row.kind);
  if (empty.length === counts.length) return [check('availability', 'FAIL', 'No onboarding type has a free slot to book', 'Check working days, hours and holidays in Onboarding › Settings')];
  if (empty.length) return [check('availability', 'WARN', 'Some onboarding types have no free slot', empty.join(', '))];
  return [check('availability', 'PASS', 'Every onboarding type has free slots')];
}

async function surveyChecks(): Promise<IntegrationCheck[]> {
  const missing: string[] = [];
  for (const kind of SURVEY_KINDS) {
    if (!(await onboardingEngine.survey(kind))) missing.push(kind);
  }
  return missing.length
    ? [check('surveys', 'WARN', 'Some onboarding types have no active survey', missing.join(', '))]
    : [check('surveys', 'PASS', 'Every onboarding type has an active survey')];
}

async function openWaChecks(): Promise<IntegrationCheck[]> {
  const [settings, accounts] = await Promise.all([channelSettings(), connectedAccounts().catch(() => [])]);
  const anyOn = settings.events.some((row) => row.openwa);
  if (!settings.openwa_account) {
    return [check('openwa_account', anyOn ? 'FAIL' : 'WARN', 'No OpenWA number is picked for onboarding messages')];
  }
  const connected = accounts.some((account) => account.key === settings.openwa_account);
  return connected
    ? [check('openwa_account', 'PASS', 'The onboarding OpenWA number is connected')]
    : [check('openwa_account', 'FAIL', 'The onboarding OpenWA number is not connected', 'Reconnect it in Communications › WhatsApp')];
}

async function botChecks(): Promise<IntegrationCheck[]> {
  const flows = await onboardingFlows();
  if (flows.length === 0) return [check('bot', 'WARN', 'No OpenWA bot uses onboarding steps yet')];
  return flows.map((flow) => {
    const issues = validateGraph({ nodes: flow.nodes, edges: flow.edges }, flow.channel, flow.provider ?? 'OPENWA');
    if (issues.length) return check('bot', 'FAIL', `${flow.name}: ${issues.length} problem(s) to fix`, issues.map((issue) => issue.message).join('; '));
    if (flow.status !== 'ACTIVE') return check('bot', 'WARN', `${flow.name} is valid but not active`);
    return check('bot', 'PASS', `${flow.name} is active${flow.test_mode ? ' in test mode' : ''}`);
  });
}

async function hookChecks(): Promise<IntegrationCheck[]> {
  const [enabled, dead] = await Promise.all([
    OnboardingCallbackHookModel.countDocuments({ enabled: true }),
    OnboardingDeliveryModel.countDocuments({ status: 'DEAD', test: false }),
  ]);
  const out = [check('hooks', enabled ? 'PASS' : 'WARN', enabled ? `${enabled} callback hook(s) switched on` : 'No callback hook is switched on')];
  if (dead) out.push(check('dead_deliveries', 'FAIL', `${dead} callback(s) gave up after every retry`, 'Retry them from the deliveries table'));
  return out;
}

/** One check that throws becomes a FAIL row of its own, so one broken area never hides the rest. */
async function guarded(key: string, run: () => Promise<IntegrationCheck[]>): Promise<IntegrationCheck[]> {
  try {
    return await run();
  } catch (error) {
    return [check(key, 'FAIL', 'This check could not run', errorText(error))];
  }
}

export const onboardingIntegrationChecks = {
  /** Every integration's switch and last success or failure, plus the delivery backlog. */
  async health() {
    const [integrations, pending, failed, dead, accounts] = await Promise.all([
      OnboardingIntegrationModel.find().select('key name kind enabled last_success_at last_failure_at').sort({ kind: 1, name: 1 }).lean(),
      OnboardingDeliveryModel.countDocuments({ status: 'PENDING' }),
      OnboardingDeliveryModel.countDocuments({ status: 'FAILED' }),
      OnboardingDeliveryModel.countDocuments({ status: 'DEAD', test: false }),
      connectedAccounts().catch(() => []),
    ]);
    return {
      integrations: integrations.map((row) => ({
        key: row.key,
        name: row.name,
        kind: row.kind,
        enabled: row.enabled,
        healthy: row.enabled && (!row.last_failure_at || (row.last_success_at != null && row.last_success_at > row.last_failure_at)),
        last_success_at: row.last_success_at ? row.last_success_at.toISOString() : null,
        last_failure_at: row.last_failure_at ? row.last_failure_at.toISOString() : null,
      })),
      deliveries_pending: pending,
      deliveries_failed: failed,
      deliveries_dead: dead,
      openwa_connected_accounts: accounts.map((account) => account.key),
    };
  },

  /** Everything that would stop a website, WhatsApp or API applicant from booking, worst first. */
  async validate(): Promise<IntegrationCheck[]> {
    const groups = await Promise.all([
      guarded('availability', availabilityChecks),
      guarded('surveys', surveyChecks),
      guarded('openwa_account', openWaChecks),
      guarded('bot', botChecks),
      guarded('hooks', hookChecks),
    ]);
    const rank: Record<CheckStatus, number> = { FAIL: 0, WARN: 1, PASS: 2 };
    return groups.flat().sort((a, b) => rank[a.status] - rank[b.status]);
  },

  /** Runs one testable endpoint with these params — the very handler a partner's request reaches. */
  async testApi(endpointId: string, params: ApiArgs, source: 'API' | 'MCP' = 'API'): Promise<ApiTestResult> {
    const endpoint = endpointById(endpointId);
    if (!endpoint) throw new GraphQLError('Unknown endpoint', { extensions: { code: 'NOT_FOUND' } });
    if (!endpoint.testable) throw new GraphQLError('This endpoint changes data, so it cannot be tested from here', { extensions: { code: 'BAD_USER_INPUT' } });
    const correlation = newCorrelationId();
    const started = Date.now();
    let result: ApiTestResult;
    try {
      const body = await ONBOARDING_API_HANDLERS[endpoint.id](params);
      result = { endpoint_id: endpoint.id, ok: true, duration_ms: Date.now() - started, correlation_id: correlation, response: maskForLog(body), error: '' };
    } catch (error) {
      result = { endpoint_id: endpoint.id, ok: false, duration_ms: Date.now() - started, correlation_id: correlation, response: '', error: errorText(error) };
    }
    await logIntegration({
      kind: 'API_REQUEST',
      status: result.ok ? 'SUCCESS' : 'FAILED',
      source,
      integration: 'TEST',
      event_type: `test:${endpoint.id}`,
      correlation_id: correlation,
      duration_ms: result.duration_ms,
      error: result.error,
      summary: `Test ${endpoint.method} ${endpoint.path}`,
      request: params,
    });
    return result;
  },

  /** Every read-only endpoint once, with the first onboarding type and its first free day. */
  async runSafeTests(source: 'API' | 'MCP' = 'API'): Promise<ApiTestResult[]> {
    const kind = SURVEY_KINDS[0];
    const [firstDate] = await onboardingEngine.dates(kind).catch(() => []);
    const params: Record<string, ApiArgs> = { survey: { kind }, dates: { kind }, slots: { kind, date: firstDate?.date ?? '' } };
    const out: ApiTestResult[] = [];
    for (const endpoint of ONBOARDING_API_CATALOGUE.filter((row) => row.testable)) {
      out.push(await this.testApi(endpoint.id, params[endpoint.id] ?? {}, source));
    }
    return out;
  },
};
