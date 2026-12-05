import { Types } from 'mongoose';
import { McpToolCallModel } from '@microservices/mcp/usage/usage.model';
import { AutomationRunModel } from '../../automation.model';
import { BOT_TOOL_PATTERN, botMcpCallsTable, botSessionsTable } from '../../bot/bot.sessions';

const flowId = new Types.ObjectId();
const at = (iso: string) => new Date(iso);

/** A run as stored, written straight to the collection so a legacy shape (no provider) stays as it was. */
const run = (over: Record<string, unknown>) => ({
  flow_id: flowId,
  flow_name: 'Support',
  channel: 'WHATSAPP',
  provider: 'OPENWA',
  account_key: 'acc1',
  mode: 'LIVE',
  deliver: true,
  status: 'COMPLETED',
  contact: { name: 'Asha', phone: '919876543210', email: '' },
  contact_key: '919876543210',
  trigger_text: 'hello',
  messages: [],
  graph: { nodes: [{ id: 't', kind: 'trigger', x: 0, y: 0, data: {} }], edges: [] },
  variables: { secret: 'never listed' },
  steps: [{ node_id: 't', kind: 'trigger', title: '', status: 'OK', detail: '', at: at('2026-12-01T10:00:00.000Z') }],
  started_at: at('2026-12-01T10:00:00.000Z'),
  finished_at: null,
  created_at: at('2026-12-01T10:00:00.000Z'),
  updated_at: at('2026-12-01T10:00:00.000Z'),
  ...over,
});

describe('botSessionsTable', () => {
  it("lists one provider's WhatsApp runs, newest change first, as session rows", async () => {
    await AutomationRunModel.collection.insertMany([
      run({
        trigger_text: 'first',
        status: 'WAITING_REPLY',
        messages: [
          { id: 'm1', direction: 'IN', kind: 'text', text: 'hi', at: at('2026-12-01T10:00:00.000Z') },
          { id: 'm2', direction: 'OUT', kind: 'text', text: 'x'.repeat(250), at: at('2026-12-01T10:01:00.000Z') },
        ],
        updated_at: at('2026-12-02T10:00:00.000Z'),
      }),
      run({ trigger_text: 'second', finished_at: at('2026-12-01T11:00:00.000Z'), updated_at: at('2026-12-01T11:00:00.000Z') }),
      run({ provider: 'AISENSY', trigger_text: 'other provider' }),
      run({ channel: 'EMAIL', trigger_text: 'email run' }),
    ]);

    const result = await botSessionsTable('OPENWA');

    expect(result.total).toBe(2);
    expect(result.rows.map((row) => row.status)).toEqual(['WAITING_REPLY', 'COMPLETED']);
    expect(result.rows[0]).toEqual({
      id: expect.any(String),
      flow_id: String(flowId),
      flow_name: 'Support',
      account_key: 'acc1',
      mode: 'LIVE',
      status: 'WAITING_REPLY',
      contact_name: 'Asha',
      contact_phone: '919876543210',
      message_count: 2,
      last_message: 'x'.repeat(200),
      last_direction: 'OUT',
      started_at: '2026-12-01T10:00:00.000Z',
      updated_at: '2026-12-02T10:00:00.000Z',
      finished_at: null,
    });
    expect(result.rows[1].finished_at).toBe('2026-12-01T11:00:00.000Z');
  });

  it('counts an AiSensy run saved before providers existed as AiSensy, and shows its blank number as the default', async () => {
    await AutomationRunModel.collection.insertMany([
      run({ provider: null, account_key: '', contact: null, started_at: null, updated_at: undefined }),
      run({ provider: 'AISENSY', account_key: 'sales' }),
      run({ provider: 'OPENWA' }),
    ]);

    const result = await botSessionsTable('AISENSY', { sort_by: 'created_at', sort_dir: 'asc' });

    expect(result.total).toBe(2);
    const legacy = result.rows.find((row) => row.account_key === 'default');
    expect(legacy).toEqual(
      expect.objectContaining({
        contact_name: '',
        contact_phone: '',
        message_count: 0,
        last_message: '',
        last_direction: '',
        started_at: null,
        updated_at: null,
      })
    );
    expect(result.rows.map((row) => row.account_key).sort()).toEqual(['default', 'sales']);
  });

  it('searches and filters runs, and never reads the graph, variables or steps', async () => {
    await AutomationRunModel.collection.insertMany([
      run({ contact: { name: 'Ravi', phone: '919811111111', email: '' }, contact_key: '919811111111', account_key: 'acc2' }),
      run({}),
    ]);

    const searched = await botSessionsTable('OPENWA', { search: 'Ravi' });
    expect(searched.rows.map((row) => row.contact_name)).toEqual(['Ravi']);

    const filtered = await botSessionsTable('OPENWA', { filters: [{ field: 'contact_phone', op: 'eq', value: '919876543210' }] });
    expect(filtered.rows.map((row) => row.contact_name)).toEqual(['Asha']);

    expect(JSON.stringify(searched.rows)).not.toContain('never listed');
  });
});

const call = (tool: string, over: Record<string, unknown> = {}) => ({
  user_id: new Types.ObjectId(),
  user_email: 'asha@duncit.com',
  client_name: 'Claude',
  endpoint: '/mcp/crm',
  tool,
  category: 'crm',
  kind: 'write',
  risk: 'MEDIUM',
  reason: 'Asked to set up the bot',
  args_preview: '{"name":"Support"}',
  status: 'OK',
  error_message: null,
  duration_ms: 42,
  ...over,
});

describe('BOT_TOOL_PATTERN', () => {
  it('names the tools that build, run or connect WhatsApp bots, and nothing else', () => {
    for (const tool of ['ai_automation_save', 'agents_whatsapp_bot_events', 'aisensy_number_save', 'crm_wa_accounts', 'crm_wa_add_account', 'crm_wa_qr', 'crm_wa_status', 'crm_wa_engines']) {
      expect(BOT_TOOL_PATTERN.test(tool)).toBe(true);
    }
    for (const tool of ['crm_wa_send_text', 'crm_wa_statuses', 'pods_money_split', 'crm_wa_contacts']) {
      expect(BOT_TOOL_PATTERN.test(tool)).toBe(false);
    }
  });
});

describe('botMcpCallsTable', () => {
  it('lists only the bot tools, newest first, with empty strings for what was not recorded', async () => {
    await McpToolCallModel.create([
      call('ai_automation_save', { created_at: at('2026-12-01T10:00:00.000Z') }),
      call('crm_wa_status', { user_email: null, reason: null, status: 'ERROR', error_message: 'Gateway down', created_at: at('2026-12-02T10:00:00.000Z') }),
      call('crm_wa_send_text', { created_at: at('2026-12-03T10:00:00.000Z') }),
    ]);

    const result = await botMcpCallsTable();

    expect(result.total).toBe(2);
    expect(result.rows.map((row) => row.tool)).toEqual(['crm_wa_status', 'ai_automation_save']);
    expect(result.rows[0]).toEqual({
      id: expect.any(String),
      tool: 'crm_wa_status',
      status: 'ERROR',
      risk: 'MEDIUM',
      endpoint: '/mcp/crm',
      client_name: 'Claude',
      user_email: '',
      reason: '',
      args_preview: '{"name":"Support"}',
      error_message: 'Gateway down',
      duration_ms: 42,
      created_at: expect.any(String),
    });
    expect(result.rows[1]).toEqual(expect.objectContaining({ user_email: 'asha@duncit.com', reason: 'Asked to set up the bot', error_message: '' }));
  });

  it('filters the bot tools by status', async () => {
    await McpToolCallModel.create([call('ai_automation_save'), call('ai_automation_save', { status: 'DENIED' })]);
    const result = await botMcpCallsTable({ filters: [{ field: 'status', op: 'eq', value: 'DENIED' }] });
    expect(result.rows.map((row) => row.status)).toEqual(['DENIED']);
  });
});
