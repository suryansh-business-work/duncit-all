/**
 * aisensy_* message tools: one WhatsApp message, or a page of them, read from
 * the unified delivery log through the portal's own GraphQL, as the signed-in
 * person. Every operation must be valid against the API actually served, the
 * arguments are checked before anything is asked, and a message nobody has is
 * said to be missing rather than made up.
 */
import { Kind, validate, type DocumentNode, type OperationDefinitionNode } from 'graphql';
import { getVariableValues } from 'graphql/execution/values';
import { ToolInputError } from '../../execute/validate';
import { GATEWAY_ENDPOINT } from '../../mcp.constants';
import { CURATED_TOOLS } from '../../tools/curated';
import {
  AISENSY_MESSAGE_TOOLS,
  getDeliveryReceiptsTool,
  getFailedMessagesTool,
  getFailureDetailsTool,
  getMessageDetailsTool,
  getMessageStatusTool,
  searchMessagesTool,
} from '../../tools/aisensy/aisensy.messages.tools';
import { toolContext, type FakeContext } from './fixtures';
import { servedSchema } from './served-schema';

// The schema Apollo serves, which is what these tools run against.
const schema = servedSchema();

const LOG_ID = '64b7f0c2a1e4c9d3f0a1b2c3';

const message = (over: Record<string, unknown> = {}) => ({
  id: LOG_ID,
  kind: 'MESSAGE',
  message_status: 'SENT',
  delivery_status: 'DELIVERED',
  verification: 'PROVIDER_CONFIRMED',
  submitted_at: '2026-12-05T10:00:00.000Z',
  sent_at: '2026-12-05T10:00:02.000Z',
  delivered_at: '2026-12-05T10:00:05.000Z',
  read_at: null,
  replied_at: null,
  failed_at: null,
  expired_at: null,
  failure_code: '',
  failure_reason: '',
  resolved_failure_code: '',
  provider_response: '{"success":"true"}',
  retry_block: 'NOT_FAILED',
  last_checked_at: null,
  check_error: '',
  timeline: [
    { state: 'CREATED', at: '2026-12-05T10:00:00.000Z', source: 'RECORD', detail: '' },
    { state: 'SUBMITTED', at: '2026-12-05T10:00:00.000Z', source: 'SUBMIT', detail: '' },
    { state: 'SENT', at: '2026-12-05T10:00:02.000Z', source: 'WEBHOOK', detail: 'sent' },
    { state: 'DELIVERED', at: '2026-12-05T10:00:05.000Z', source: 'RECONCILE', detail: 'DELIVERED' },
    { state: 'READ', at: '2026-12-05T10:01:00.000Z', source: 'REPLAY', detail: 'read' },
  ],
  webhook_events: [{ id: 'w1', processing_status: 'PROCESSED' }],
  ...over,
});

let context: FakeContext;
beforeEach(() => {
  context = toolContext({ endpoint: 'communications' });
});

const respond = (field: string, value: unknown) => context.execute.mockResolvedValue({ data: { [field]: value } });
const lastCall = () => context.execute.mock.calls.at(-1) as [DocumentNode, Record<string, unknown>];
const operationName = (document: DocumentNode) => (document.definitions[0] as OperationDefinitionNode).name?.value;

/** The document is valid for the served API, and the variables the tool sent are what its operation accepts. */
function expectServedCall([document, variables]: [DocumentNode, Record<string, unknown>]) {
  expect(validate(schema, document)).toEqual([]);
  const operation = document.definitions.find((definition): definition is OperationDefinitionNode => definition.kind === Kind.OPERATION_DEFINITION);
  const coerced = getVariableValues(schema, operation?.variableDefinitions ?? [], variables);
  expect(coerced.errors ?? []).toEqual([]);
  expect(operation?.operation).toBe('query');
}

describe('the message tools', () => {
  it.each(AISENSY_MESSAGE_TOOLS.map((tool) => [tool.name, tool] as const))('%s is read-only, unconfirmed, on the gateway and Communications', (_name, tool) => {
    expect(tool).toMatchObject({ risk: 'READ', confirm: false, outward: false, category: 'communications', listedOn: [GATEWAY_ENDPOINT, 'communications'] });
    expect(CURATED_TOOLS).toContain(tool);
  });

  it('ask the served API only valid, read-only questions with variables it accepts', async () => {
    respond('whatsappDeliveryByMessageId', message());
    await getMessageStatusTool.run(context, { message_id: 'mid-1' });
    respond('whatsappDeliveryMessage', message());
    await getMessageDetailsTool.run(context, { log_id: LOG_ID, kind: 'RECIPIENT' });
    respond('whatsappDeliveryLog', { rows: [], total: 0, page: 1, page_size: 25 });
    await searchMessagesTool.run(context, { search: 'asha', provider: 'AISENSY', delivery_status: ['FAILED'], from: '2026-12-01T00:00:00Z' });
    await getFailedMessagesTool.run(context, { states: ['SKIPPED'], to: '2026-12-02T00:00:00Z' });
    for (const call of context.execute.mock.calls as [DocumentNode, Record<string, unknown>][]) expectServedCall(call);
  });
});

describe('finding one message', () => {
  it.each([
    [{}, 'neither id'],
    [{ message_id: 'mid-1', log_id: LOG_ID }, 'both ids'],
    [{ log_id: 'not-an-object-id' }, 'a log id that is not one'],
    [{ message_id: '   ' }, 'a blank message id'],
    [{ message_id: 'x'.repeat(201) }, 'a message id that is too long'],
    [{ log_id: LOG_ID, kind: 'CAMPAIGN' }, 'an unknown kind'],
    [{ message_id: 'mid-1', extra: true }, 'an unknown argument'],
  ])('refuses %j (%s) without asking the API', async (args, _reason) => {
    await expect(getMessageStatusTool.run(context, args)).rejects.toBeInstanceOf(ToolInputError);
    expect(context.execute).not.toHaveBeenCalled();
  });

  it('looks a provider id up across every record, trimmed', async () => {
    respond('whatsappDeliveryByMessageId', message());
    await getMessageStatusTool.run(context, { message_id: ' wamid.HBgM ' });
    const [document, variables] = lastCall();
    expect(operationName(document)).toBe('McpAisensyMessageById');
    expect(variables).toEqual({ message_id: 'wamid.HBgM' });
  });

  it('opens a log row by its kind and id, taking MESSAGE when no kind is given', async () => {
    respond('whatsappDeliveryMessage', message());
    await getMessageStatusTool.run(context, { log_id: LOG_ID, kind: 'COMMUNICATION' });
    expect(lastCall()[1]).toEqual({ kind: 'COMMUNICATION', id: LOG_ID });
    await getMessageStatusTool.run(context, { log_id: LOG_ID.toUpperCase() });
    expect(lastCall()[1]).toEqual({ kind: 'MESSAGE', id: LOG_ID.toUpperCase() });
    expect(operationName(lastCall()[0])).toBe('McpAisensyMessage');
  });

  it.each([
    [getMessageStatusTool, { message_id: 'mid-9' }, 'whatsappDeliveryByMessageId', 'No WhatsApp message has the id mid-9. Nothing was sent or changed.'],
    [getMessageDetailsTool, { log_id: LOG_ID }, 'whatsappDeliveryMessage', `No WhatsApp message has the log id ${LOG_ID}. Nothing was sent or changed.`],
    [getDeliveryReceiptsTool, { log_id: LOG_ID }, 'whatsappDeliveryMessage', `No WhatsApp message has the log id ${LOG_ID}. Nothing was sent or changed.`],
    [getFailureDetailsTool, { message_id: 'mid-9' }, 'whatsappDeliveryByMessageId', 'No WhatsApp message has the id mid-9. Nothing was sent or changed.'],
  ])('%#: says plainly when no record has the message', async (tool, args, field, text) => {
    respond(field, null);
    await expect(tool.run(context, args)).resolves.toEqual({ found: false, message: text });
  });

  it('passes on the API’s own refusal', async () => {
    context.execute.mockResolvedValue({ data: null, errors: [{ message: 'Access Denied', extensions: { code: 'FORBIDDEN' } }] });
    await expect(getMessageDetailsTool.run(context, { message_id: 'mid-1' })).rejects.toMatchObject({ message: 'Access Denied', extensions: { code: 'FORBIDDEN' } });
  });
});

describe('aisensy_get_message_status', () => {
  it('says where the message is, how sure that is, and when each thing happened', async () => {
    respond('whatsappDeliveryByMessageId', message({ last_checked_at: '2026-12-05T11:00:00.000Z', check_error: 'none' }));
    await expect(getMessageStatusTool.run(context, { message_id: 'mid-1' })).resolves.toEqual({
      found: true,
      summary: 'DELIVERED (reported by WhatsApp).',
      id: LOG_ID,
      kind: 'MESSAGE',
      message_status: 'SENT',
      delivery_status: 'DELIVERED',
      verification: 'PROVIDER_CONFIRMED',
      times: {
        submitted_at: '2026-12-05T10:00:00.000Z',
        sent_at: '2026-12-05T10:00:02.000Z',
        delivered_at: '2026-12-05T10:00:05.000Z',
        read_at: null,
        replied_at: null,
        failed_at: null,
        expired_at: null,
      },
      failure_code: '',
      failure_reason: '',
      last_checked_at: '2026-12-05T11:00:00.000Z',
      check_error: 'none',
    });
  });

  it.each([
    ['SUBMITTED_ONLY', 'SUBMITTED', 'SUBMITTED (only the provider’s acceptance is known; WhatsApp has not reported delivery).'],
    ['NOT_SENT', 'REJECTED', 'REJECTED (it never reached the provider).'],
  ])('words %s honestly', async (verification, delivery_status, summary) => {
    respond('whatsappDeliveryByMessageId', message({ verification, delivery_status }));
    expect(await getMessageStatusTool.run(context, { message_id: 'mid-1' })).toMatchObject({ summary });
  });
});

describe('aisensy_get_message_details', () => {
  it('returns the message in full with its summary', async () => {
    const full = message();
    respond('whatsappDeliveryMessage', full);
    await expect(getMessageDetailsTool.run(context, { log_id: LOG_ID })).resolves.toEqual({ found: true, summary: 'DELIVERED (reported by WhatsApp).', message: full });
  });
});

describe('aisensy_get_delivery_receipts', () => {
  it('keeps only what was heard from WhatsApp’s side, never creation or the handover', async () => {
    respond('whatsappDeliveryMessage', message());
    const result = (await getDeliveryReceiptsTool.run(context, { log_id: LOG_ID })) as { receipts: { source: string }[] };
    expect(result).toMatchObject({ found: true, delivery_status: 'DELIVERED', webhook_events: [{ id: 'w1', processing_status: 'PROCESSED' }] });
    expect(result.receipts.map((entry) => entry.source)).toEqual(['WEBHOOK', 'RECONCILE', 'REPLAY']);
  });

  it('is an empty list when WhatsApp reported nothing yet', async () => {
    respond('whatsappDeliveryMessage', message({ delivery_status: 'SUBMITTED', verification: 'SUBMITTED_ONLY', timeline: [{ state: 'CREATED', source: 'RECORD' }] }));
    expect(await getDeliveryReceiptsTool.run(context, { log_id: LOG_ID })).toMatchObject({ receipts: [] });
  });
});

describe('aisensy_get_failure_details', () => {
  it('explains a failure, and lets it be sent again only when nothing blocks it', async () => {
    const failed = message({
      delivery_status: 'FAILED',
      failure_code: '131026',
      resolved_failure_code: '131026',
      failure_reason: 'Message undeliverable',
      failed_at: '2026-12-05T10:01:00.000Z',
      retry_block: '',
    });
    respond('whatsappDeliveryMessage', failed);
    await expect(getFailureDetailsTool.run(context, { log_id: LOG_ID })).resolves.toEqual({
      found: true,
      failed: true,
      summary: 'FAILED (reported by WhatsApp).',
      delivery_status: 'FAILED',
      failure_code: '131026',
      resolved_failure_code: '131026',
      failure_reason: 'Message undeliverable',
      failed_at: '2026-12-05T10:01:00.000Z',
      provider_response: '{"success":"true"}',
      retry_block: '',
      can_retry: true,
    });
    respond('whatsappDeliveryMessage', { ...failed, delivery_status: 'REJECTED', verification: 'NOT_SENT', retry_block: 'ONE_TIME_CODE' });
    expect(await getFailureDetailsTool.run(context, { log_id: LOG_ID })).toMatchObject({ failed: true, can_retry: false, retry_block: 'ONE_TIME_CODE' });
    respond('whatsappDeliveryMessage', { ...failed, delivery_status: 'EXPIRED' });
    expect(await getFailureDetailsTool.run(context, { log_id: LOG_ID })).toMatchObject({ failed: true, can_retry: true });
  });

  it('says so plainly when the message did not fail', async () => {
    respond('whatsappDeliveryMessage', message());
    expect(await getFailureDetailsTool.run(context, { log_id: LOG_ID })).toMatchObject({
      failed: false,
      can_retry: false,
      summary: 'This message did not fail: it is DELIVERED.',
    });
  });
});

describe('aisensy_search_messages', () => {
  beforeEach(() => respond('whatsappDeliveryLog', { rows: [{ id: 'r1' }], total: 1, page: 2, page_size: 10 }));

  it('turns every filter into the log’s own, in one page, and returns the page as served', async () => {
    const result = await searchMessagesTool.run(context, {
      search: ' asha ',
      provider: 'OPENWA',
      delivery_status: ['FAILED', 'UNKNOWN'],
      campaign: 'welcome',
      template: 'welcome_tpl',
      phone: '98765',
      source: 'TEST',
      from: '2026-12-01T00:00:00Z',
      to: '2026-12-02T00:00:00Z',
      sort_by: 'cost',
      sort_dir: 'asc',
      page: 2,
      page_size: 10,
    });
    expect(result).toEqual({ rows: [{ id: 'r1' }], total: 1, page: 2, page_size: 10 });
    expect(lastCall()[1]).toEqual({
      input: {
        filters: [
          { field: 'provider', op: 'eq', value: 'OPENWA' },
          { field: 'delivery_status', op: 'in', values: ['FAILED', 'UNKNOWN'] },
          { field: 'campaign', op: 'eq', value: 'welcome' },
          { field: 'template', op: 'eq', value: 'welcome_tpl' },
          { field: 'phone', op: 'contains', value: '98765' },
          { field: 'source', op: 'eq', value: 'TEST' },
          { field: 'created_at', op: 'between', values: ['2026-12-01T00:00:00Z', '2026-12-02T00:00:00Z'] },
        ],
        search: 'asha',
        page: 2,
        page_size: 10,
        sort_by: 'cost',
        sort_dir: 'asc',
      },
    });
  });

  it('asks for the newest 25 of everything when nothing is given', async () => {
    await searchMessagesTool.run(context, { delivery_status: [] });
    expect(lastCall()[1]).toEqual({ input: { filters: [], search: null, page: 1, page_size: 25, sort_by: 'created_at', sort_dir: 'desc' } });
  });

  it('opens a date range at either end', async () => {
    const before = Date.now();
    await searchMessagesTool.run(context, { from: '2026-12-01T00:00:00Z' });
    const [filter] = (lastCall()[1].input as { filters: { values: string[] }[] }).filters;
    expect(filter.values[0]).toBe('2026-12-01T00:00:00Z');
    expect(Date.parse(filter.values[1])).toBeGreaterThanOrEqual(before);
    await searchMessagesTool.run(context, { to: '2026-12-02T00:00:00Z' });
    expect((lastCall()[1].input as { filters: unknown[] }).filters).toEqual([
      { field: 'created_at', op: 'between', values: ['1970-01-01T00:00:00.000Z', '2026-12-02T00:00:00Z'] },
    ]);
  });

  it.each([[{ provider: 'SMS' }], [{ delivery_status: ['LOST'] }], [{ from: 'yesterday' }], [{ page_size: 101 }], [{ page: 0 }], [{ sort_by: 'secret' }], [{ phone: '1'.repeat(21) }]])(
    'refuses %j without asking the API',
    async (args) => {
      await expect(searchMessagesTool.run(context, args)).rejects.toBeInstanceOf(ToolInputError);
      expect(context.execute).not.toHaveBeenCalled();
    }
  );
});

describe('aisensy_get_failed_messages', () => {
  beforeEach(() => respond('whatsappDeliveryLog', { rows: [], total: 0, page: 1, page_size: 25 }));

  it('reads FAILED, REJECTED and EXPIRED by default', async () => {
    await getFailedMessagesTool.run(context, {});
    expect(lastCall()[1]).toEqual({
      input: {
        filters: [{ field: 'delivery_status', op: 'in', values: ['FAILED', 'REJECTED', 'EXPIRED'] }],
        search: null,
        page: 1,
        page_size: 25,
        sort_by: 'created_at',
        sort_dir: 'desc',
      },
    });
  });

  it('narrows by the states, provider, campaign and window asked for', async () => {
    await getFailedMessagesTool.run(context, { states: ['SKIPPED'], provider: 'AISENSY', campaign: 'diwali', from: '2026-12-01T00:00:00Z', to: '2026-12-02T00:00:00Z', page: 3 });
    expect((lastCall()[1].input as { filters: unknown[]; page: number }).filters).toEqual([
      { field: 'delivery_status', op: 'in', values: ['SKIPPED'] },
      { field: 'provider', op: 'eq', value: 'AISENSY' },
      { field: 'campaign', op: 'eq', value: 'diwali' },
      { field: 'created_at', op: 'between', values: ['2026-12-01T00:00:00Z', '2026-12-02T00:00:00Z'] },
    ]);
    await getFailedMessagesTool.run(context, { states: [] });
    expect((lastCall()[1].input as { filters: { values: string[] }[] }).filters[0].values).toEqual(['FAILED', 'REJECTED', 'EXPIRED']);
  });

  it('refuses a state that is not a failure', async () => {
    await expect(getFailedMessagesTool.run(context, { states: ['DELIVERED'] })).rejects.toBeInstanceOf(ToolInputError);
  });
});
