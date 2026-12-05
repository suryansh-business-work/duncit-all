/**
 * aisensy_* operations tools: the webhook's posts and health, asking AiSensy
 * again, replaying a post, billing, the wallet, a diagnosis — and the one tool
 * that sends (a failed message again), which is confirmed first. None of them
 * resends a message whose fate is unknown.
 */
import { Kind, validate, type DocumentNode, type OperationDefinitionNode } from 'graphql';
import { getVariableValues } from 'graphql/execution/values';
import { needsConfirmation, riskOf } from '../../catalog/risk';
import { ToolInputError } from '../../execute/validate';
import { GATEWAY_ENDPOINT } from '../../mcp.constants';
import { CURATED_TOOLS } from '../../tools/curated';
import {
  AISENSY_OPS_TOOLS,
  getBillingLogsTool,
  getWalletBalanceTool,
  getWebhookEventTool,
  getWebhookHealthTool,
  getWebhookLogsTool,
  reconcileDeliveryTool,
  replayFailedWebhookTool,
  retryFailedMessageTool,
  runDiagnosticsTool,
  syncMessageStatusTool,
} from '../../tools/aisensy/aisensy.ops.tools';
import { toolContext, type FakeContext } from './fixtures';
import { servedSchema } from './served-schema';

// The schema Apollo serves, which is what these tools run against.
const schema = servedSchema();

const ID = '64b7f0c2a1e4c9d3f0a1b2c3';

let context: FakeContext;
beforeEach(() => {
  context = toolContext({ endpoint: 'communications' });
});

const respond = (field: string, value: unknown) => context.execute.mockResolvedValue({ data: { [field]: value } });
const lastCall = () => context.execute.mock.calls.at(-1) as [DocumentNode, Record<string, unknown>];
/** Answer each operation by the field it asks for. */
const answerBy = (byField: Record<string, unknown>) =>
  context.execute.mockImplementation((document: DocumentNode) => {
    const operation = document.definitions[0] as OperationDefinitionNode;
    const selection = operation.selectionSet.selections[0] as { name: { value: string } };
    return Promise.resolve({ data: { [selection.name.value]: byField[selection.name.value] } });
  });

function expectServedCall([document, variables]: [DocumentNode, Record<string, unknown>]) {
  expect(validate(schema, document)).toEqual([]);
  const operation = document.definitions.find((definition): definition is OperationDefinitionNode => definition.kind === Kind.OPERATION_DEFINITION);
  expect(getVariableValues(schema, operation?.variableDefinitions ?? [], variables).errors ?? []).toEqual([]);
  return operation?.operation;
}

const HEALTHY = {
  status: 'OK',
  checks: [
    { key: 'SECRET_CONFIGURED', level: 'OK', value: 'yes' },
    { key: 'RECONCILER', level: 'OK', value: '' },
  ],
};
const stats = (total: Record<string, number>, failure_reasons: unknown[] = []) => ({
  from: '2026-11-28T00:00:00.000Z',
  to: '2026-12-05T00:00:00.000Z',
  total: { attempts: 0, accepted: 0, delivered: 0, failed: 0, unknown: 0, pending: 0, delivery_rate: 0, estimated_cost: 0, ...total },
  failure_reasons,
  actual_cost: null,
  wallet: { balance: 120 },
});

describe('the operations tools', () => {
  it('are on the gateway and Communications; the writes say so, and the two that act on a person’s message are confirmed', () => {
    for (const tool of AISENSY_OPS_TOOLS) {
      expect(tool).toMatchObject({ category: 'communications', listedOn: [GATEWAY_ENDPOINT, 'communications'] });
      expect(CURATED_TOOLS).toContain(tool);
    }
    expect(retryFailedMessageTool).toMatchObject({ risk: 'WRITE', confirm: true, outward: true });
    expect(replayFailedWebhookTool).toMatchObject({ risk: 'WRITE', confirm: true, outward: false });
    expect(syncMessageStatusTool).toMatchObject({ risk: 'WRITE', confirm: false });
    expect(reconcileDeliveryTool).toMatchObject({ risk: 'WRITE', confirm: false });
    for (const tool of [getWebhookLogsTool, getWebhookEventTool, getWebhookHealthTool, getBillingLogsTool, getWalletBalanceTool, runDiagnosticsTool]) {
      expect(tool).toMatchObject({ risk: 'READ', confirm: false });
    }
  });

  it('make the same mutations confirmed when they are called as plain GraphQL tools', () => {
    expect(needsConfirmation('MUTATION', 'retryWhatsappMessage')).toBe(true);
    expect(needsConfirmation('MUTATION', 'replayAisensyWebhook')).toBe(true);
    expect(riskOf('QUERY', 'whatsappDeliveryLog')).toBe('READ');
  });

  it('ask the served API only valid operations with variables it accepts, and change data only where they say they do', async () => {
    answerBy({
      aisensyWebhookLogs: { rows: [], total: 0, page: 1, page_size: 25 },
      aisensyWebhookLog: null,
      whatsappWebhookHealth: HEALTHY,
      replayAisensyWebhook: { id: ID },
      refreshWhatsappDeliveryStatus: { id: ID, error: '', found: [] },
      reconcileWhatsappDelivery: 0,
      whatsappDeliveryLog: { rows: [] },
      whatsappDeliveryStats: stats({}),
      whatsappWallet: { configured: true },
      retryWhatsappMessage: { log_id: '' },
    });
    const reads = [
      () => getWebhookLogsTool.run(context, { result: 'ACCEPTED', processing_status: 'FAILED', event: 'receipt.read', search: 'mid', from: '2026-12-01T00:00:00Z' }),
      () => getWebhookEventTool.run(context, { id: ID }),
      () => getWebhookHealthTool.run(context, {}),
      () => getBillingLogsTool.run(context, { from: '2026-12-01T00:00:00Z' }),
      () => getWalletBalanceTool.run(context, {}),
      () => runDiagnosticsTool.run(context, {}),
    ];
    await Promise.all(reads.map((read) => read()));
    const readCalls = context.execute.mock.calls.splice(0) as [DocumentNode, Record<string, unknown>][];
    expect(readCalls.map(expectServedCall)).toEqual(readCalls.map(() => 'query'));
    const writes = [
      () => replayFailedWebhookTool.run(context, { id: ID }),
      () => syncMessageStatusTool.run(context, { log_id: ID }),
      () => reconcileDeliveryTool.run(context, {}),
      () => retryFailedMessageTool.run(context, { log_id: ID }),
    ];
    await Promise.all(writes.map((write) => write()));
    const writeCalls = context.execute.mock.calls.splice(0) as [DocumentNode, Record<string, unknown>][];
    expect(writeCalls.map(expectServedCall)).toEqual(writes.map(() => 'mutation'));
  });
});

describe('aisensy_get_webhook_logs', () => {
  it('passes the filters on as the log’s own and pages, 25 from page 1 by default', async () => {
    const page = { rows: [{ id: 'w1' }], total: 1, page: 1, page_size: 25 };
    respond('aisensyWebhookLogs', page);
    await expect(getWebhookLogsTool.run(context, { result: 'REJECTED', search: ' wamid.X ' })).resolves.toEqual(page);
    expect(lastCall()[1]).toEqual({ filter: { result: 'REJECTED', search: 'wamid.X' }, page: 1, page_size: 25 });
    await getWebhookLogsTool.run(context, { processing_status: 'UNMATCHED', page: 4, page_size: 50 });
    expect(lastCall()[1]).toEqual({ filter: { processing_status: 'UNMATCHED' }, page: 4, page_size: 50 });
  });

  it.each([[{ result: 'MAYBE' }], [{ processing_status: 'DONE' }], [{ event: 'e'.repeat(61) }], [{ to: 'tomorrow' }], [{ page_size: 0 }]])('refuses %j', async (args) => {
    await expect(getWebhookLogsTool.run(context, args)).rejects.toBeInstanceOf(ToolInputError);
    expect(context.execute).not.toHaveBeenCalled();
  });
});

describe('aisensy_get_webhook_event', () => {
  it('returns one post in full, or says it is not kept', async () => {
    respond('aisensyWebhookLog', { id: ID, event: 'receipt.read' });
    await expect(getWebhookEventTool.run(context, { id: ID })).resolves.toEqual({ found: true, event: { id: ID, event: 'receipt.read' } });
    respond('aisensyWebhookLog', null);
    await expect(getWebhookEventTool.run(context, { id: ID })).resolves.toEqual({ found: false, message: `No webhook post with the id ${ID} is kept.` });
  });

  it('refuses an id that is not a log id', async () => {
    await expect(getWebhookEventTool.run(context, { id: 'abc' })).rejects.toThrow('must be a 24-character webhook log id');
  });
});

describe('aisensy_get_webhook_health', () => {
  it('returns the health as served', async () => {
    respond('whatsappWebhookHealth', HEALTHY);
    await expect(getWebhookHealthTool.run(context, {})).resolves.toEqual(HEALTHY);
  });
});

describe('aisensy_replay_failed_webhook', () => {
  it('replays one stored post and returns it as it now reads', async () => {
    respond('replayAisensyWebhook', { id: ID, processing_status: 'PROCESSED', replay_count: 1 });
    await expect(replayFailedWebhookTool.run(context, { id: ID })).resolves.toEqual({ event: { id: ID, processing_status: 'PROCESSED', replay_count: 1 } });
    expect(lastCall()[1]).toEqual({ id: ID });
  });

  it('passes on the refusal for a post that holds no receipt', async () => {
    context.execute.mockResolvedValue({ data: null, errors: [{ message: 'This post holds no delivery receipt to process', extensions: { code: 'BAD_USER_INPUT' } }] });
    await expect(replayFailedWebhookTool.run(context, { id: ID })).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
  });
});

describe('aisensy_sync_message_status and aisensy_reconcile_delivery', () => {
  it('asks AiSensy about one message by its log id and returns what was found', async () => {
    const answer = { id: ID, error: '', found: [{ matched: 'MESSAGE', changed: true, state: 'DELIVERED' }], message: null };
    respond('refreshWhatsappDeliveryStatus', answer);
    await expect(syncMessageStatusTool.run(context, { log_id: ID })).resolves.toEqual(answer);
    expect(lastCall()[1]).toEqual({ id: ID });
  });

  it('runs the reconciler and says how many messages it asked about', async () => {
    respond('reconcileWhatsappDelivery', 7);
    await expect(reconcileDeliveryTool.run(context, {})).resolves.toEqual({ asked_about: 7 });
  });

  it('refuses a log id that is not one', async () => {
    await expect(syncMessageStatusTool.run(context, { log_id: 'mid-1' })).rejects.toBeInstanceOf(ToolInputError);
  });
});

describe('aisensy_get_billing_logs', () => {
  it('reads the billable AiSensy messages and the window’s totals side by side', async () => {
    const page = { rows: [{ id: 'r1', cost: 0.8 }], total: 1, page: 2, page_size: 10 };
    answerBy({ whatsappDeliveryLog: page, whatsappDeliveryStats: { ...stats({ estimated_cost: 12.5 }), actual_cost: 11.2 } });
    await expect(getBillingLogsTool.run(context, { from: '2026-12-01T00:00:00Z', to: '2026-12-03T00:00:00Z', page: 2, page_size: 10 })).resolves.toEqual({
      from: '2026-11-28T00:00:00.000Z',
      to: '2026-12-05T00:00:00.000Z',
      estimated_cost: 12.5,
      actual_cost: 11.2,
      wallet: { balance: 120 },
      messages: page,
    });
    const [logCall, statsCall] = context.execute.mock.calls as [DocumentNode, Record<string, unknown>][];
    expect(logCall[1]).toEqual({
      input: {
        filters: [
          { field: 'provider', op: 'eq', value: 'AISENSY' },
          { field: 'cost', op: 'gte', value: '0.0001' },
          { field: 'created_at', op: 'between', values: ['2026-12-01T00:00:00Z', '2026-12-03T00:00:00Z'] },
        ],
        page: 2,
        page_size: 10,
        sort_by: 'created_at',
        sort_dir: 'desc',
      },
    });
    expect(statsCall[1]).toEqual({ from: '2026-12-01T00:00:00Z', to: '2026-12-03T00:00:00Z', provider: 'AISENSY' });
  });

  it('asks for the default window and first page when none is given', async () => {
    answerBy({ whatsappDeliveryLog: { rows: [] }, whatsappDeliveryStats: stats({}) });
    await getBillingLogsTool.run(context, {});
    const [logCall, statsCall] = context.execute.mock.calls as [DocumentNode, Record<string, unknown>][];
    expect(logCall[1]).toMatchObject({ input: { page: 1, page_size: 25, filters: [expect.anything(), expect.anything()] } });
    expect(statsCall[1]).toEqual({ from: null, to: null, provider: 'AISENSY' });
  });
});

describe('aisensy_get_wallet_balance', () => {
  it('reads the wallet, fresh only when asked', async () => {
    respond('whatsappWallet', { configured: true, balance: 50 });
    await expect(getWalletBalanceTool.run(context, {})).resolves.toEqual({ configured: true, balance: 50 });
    expect(lastCall()[1]).toEqual({ fresh: false });
    await getWalletBalanceTool.run(context, { fresh: true });
    expect(lastCall()[1]).toEqual({ fresh: true });
  });
});

describe('aisensy_run_diagnostics', () => {
  it('finds no problem when every check is OK and messages are getting through', async () => {
    answerBy({ whatsappWebhookHealth: HEALTHY, whatsappDeliveryStats: stats({ accepted: 10, delivered: 9 }) });
    await expect(runDiagnosticsTool.run(context, {})).resolves.toEqual({
      status: 'OK',
      findings: ['No problem found.'],
      health: HEALTHY,
      funnel: stats({ accepted: 10, delivered: 9 }).total,
      failure_reasons: [],
    });
  });

  it('names each failing check, a silent webhook, unknown messages and the top failure, with what to do', async () => {
    const health = {
      status: 'FAIL',
      checks: [
        { key: 'SECRET_CONFIGURED', level: 'FAIL', value: 'no' },
        { key: 'RECONCILER', level: 'WARN', value: '' },
        { key: 'REJECTED_POSTS', level: 'OK', value: '0' },
      ],
    };
    answerBy({
      whatsappWebhookHealth: health,
      whatsappDeliveryStats: stats({ accepted: 5, delivered: 0, unknown: 2 }, [
        { reason: 'Message undeliverable', code: '131026', count: 3 },
        { reason: 'other', code: '', count: 1 },
      ]),
    });
    const result = (await runDiagnosticsTool.run(context, { from: '2026-12-01T00:00:00Z' })) as { status: string; findings: string[] };
    expect(result.status).toBe('FAIL');
    expect(result.findings).toEqual([
      'SECRET_CONFIGURED is FAIL (no).',
      'RECONCILER is WARN.',
      'AiSensy accepted messages but none is reported delivered: check the webhook URL and secret in AiSensy, then run aisensy_reconcile_delivery.',
      '2 message(s) heard nothing for 72 hours (UNKNOWN). They are never resent automatically.',
      'Most common failure: Message undeliverable (131026), 3 time(s).',
    ]);
    expect(context.execute.mock.calls.map(([, variables]) => variables)).toContainEqual({ from: '2026-12-01T00:00:00Z', to: null, provider: 'AISENSY' });
  });

  it('words a top failure that came with no reason and no code', async () => {
    answerBy({ whatsappWebhookHealth: HEALTHY, whatsappDeliveryStats: stats({}, [{ reason: '', code: '', count: 4 }]) });
    expect(await runDiagnosticsTool.run(context, {})).toMatchObject({ findings: ['Most common failure: no reason given, 4 time(s).'] });
  });

  it('does not call a quiet window a silent webhook', async () => {
    answerBy({ whatsappWebhookHealth: HEALTHY, whatsappDeliveryStats: stats({ accepted: 0, delivered: 0 }) });
    expect(await runDiagnosticsTool.run(context, {})).toMatchObject({ findings: ['No problem found.'] });
  });
});

describe('aisensy_retry_failed_message', () => {
  it('sends the failed message again by its log id and returns the new row', async () => {
    const answer = { log_id: '64b7f0c2a1e4c9d3f0a1b2c9', delivery_status: 'SUBMITTED', message_id: 'mid-new', reason: '' };
    respond('retryWhatsappMessage', answer);
    await expect(retryFailedMessageTool.run(context, { log_id: ID })).resolves.toEqual(answer);
    expect(lastCall()[1]).toEqual({ id: ID });
  });

  it('passes on every refusal from the server, sending nothing', async () => {
    context.execute.mockResolvedValue({
      data: null,
      errors: [{ message: 'A one-time code is never stored', extensions: { code: 'BAD_USER_INPUT', reason: 'ONE_TIME_CODE' } }],
    });
    await expect(retryFailedMessageTool.run(context, { log_id: ID })).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT', reason: 'ONE_TIME_CODE' } });
  });

  it('refuses anything but one log id', async () => {
    await expect(retryFailedMessageTool.run(context, { message_id: 'mid-1' })).rejects.toBeInstanceOf(ToolInputError);
    await expect(retryFailedMessageTool.run(context, { log_id: ID, force: true })).rejects.toBeInstanceOf(ToolInputError);
    expect(context.execute).not.toHaveBeenCalled();
  });
});
