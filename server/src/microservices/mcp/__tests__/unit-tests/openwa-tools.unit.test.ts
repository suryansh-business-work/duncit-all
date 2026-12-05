import { GraphQLError } from 'graphql';
import { RUNNABLE, capabilityByOp, type Capability } from '@modules/platform/openwa/capabilities/registry';
import { OPENWA_CAPABILITY_TOOLS, capabilityTool, descriptionOf } from '../../tools/openwa/capability.tools';
import { OPENWA_LISTING, READ_DOC, WRITE_DOC, present, runOpenwa } from '../../tools/openwa/openwa.shared';
import { GATEWAY_ENDPOINT } from '../../mcp.constants';
import { OPENWA_ENDPOINTS, OPENWA_RULE } from '../../server/openwa-rules';
import { toolContext, type FakeContext } from './fixtures';

/** The openwa_* MCP tools: one per capability Duncit runs, each through openwaRead / openwaWrite as the person. */
function real(op: string): Capability {
  const capability = capabilityByOp(op);
  if (!capability) throw new Error(`no capability ${op}`);
  return capability;
}

const evidence = (data_json: string | null) => ({ status: 'OK', verification: 'VERIFIED', reasons: [], data_json });
let context: FakeContext;

beforeEach(() => {
  context = toolContext();
});

describe('present', () => {
  it('gives the gateway’s answer back as data, not JSON text', () => {
    expect(present(evidence('{"messageId":"true_1"}'))).toEqual({ status: 'OK', verification: 'VERIFIED', reasons: [], data: { messageId: 'true_1' } });
  });

  it('is null data when the answer carried none', () => {
    expect(present(evidence(null))).toEqual({ status: 'OK', verification: 'VERIFIED', reasons: [], data: null });
    expect(present(evidence(''))).toMatchObject({ data: null });
  });
});

describe('runOpenwa', () => {
  it('runs a read through openwaRead with the arguments as input_json and the AI’s reason', async () => {
    context.reason = 'The user asked which accounts exist';
    context.execute.mockResolvedValue({ data: { openwaRead: evidence('[1,2]') } });
    const result = await runOpenwa(context, 'READ', 'SessionController_findAll', { limit: 2 });
    expect(context.execute).toHaveBeenCalledWith(READ_DOC, { capability: 'SessionController_findAll', input_json: '{"limit":2}', reason: 'The user asked which accounts exist' });
    expect(result).toMatchObject({ verification: 'VERIFIED', data: [1, 2] });
  });

  it('runs a write through openwaWrite, naming the capability as the reason when the AI gave none', async () => {
    context.reason = '   ';
    context.execute.mockResolvedValue({ data: { openwaWrite: evidence(null) } });
    await runOpenwa(context, 'WRITE', 'MessageController_react', { chatId: '919811112222' });
    expect(context.execute).toHaveBeenCalledWith(WRITE_DOC, {
      capability: 'MessageController_react',
      input_json: '{"chatId":"919811112222"}',
      reason: 'MessageController_react from an AI client',
    });
    context.reason = null;
    await runOpenwa(context, 'WRITE', 'MessageController_react', {});
    expect(context.execute.mock.calls[1][1].reason).toBe('MessageController_react from an AI client');
  });

  it('passes the server’s refusal on with its code', async () => {
    context.execute.mockResolvedValue({ data: null, errors: [{ message: 'Say why (reason)', extensions: { code: 'BAD_USER_INPUT' } }] });
    const failed = runOpenwa(context, 'WRITE', 'MessageController_react', {});
    await expect(failed).rejects.toBeInstanceOf(GraphQLError);
    await expect(failed).rejects.toMatchObject({ message: 'Say why (reason)', extensions: { code: 'BAD_USER_INPUT' } });
  });
});

describe('descriptionOf', () => {
  it('describes a read: its category, risk, area and note, how to name the account, and the evidence rule', () => {
    const text = descriptionOf(real('SessionController_findAll'));
    expect(text.startsWith('[OpenWA (WhatsApp gateway) · Read-only] Sessions: ')).toBe(true);
    expect(text).toContain('Name the account with account_id (openwa_accounts)');
    expect(text).toContain('never treat UNVERIFIED as empty');
    expect(text).not.toContain('mcp_confirm');
    expect(text).not.toContain('Reaches real people');
  });

  it('tells the AI a send reaches real people and needs the user’s OK', () => {
    const text = descriptionOf(real('MessageController_sendText'));
    expect(text).toContain('· Writes data]');
    expect(text).toContain('Reaches real people on WhatsApp');
    expect(text).toContain('Needs the user’s OK (mcp_confirm).');
  });

  it('names the only engine that can do it, and ends the note with one full stop', () => {
    expect(descriptionOf(real('ChannelController_findAll'))).toContain('Only an account on the whatsapp-web.js engine can do this.');
    const reject = descriptionOf(real('CallController_reject'));
    expect(reject).toContain('· Destructive]');
    expect(reject).toContain('Only an account on the Baileys engine can do this.');
    const made: Capability = { ...real('HealthController_check'), note: 'Ends with a stop.' };
    expect(descriptionOf(made)).toContain('Ends with a stop. ');
    expect(descriptionOf(made)).not.toContain('stop..');
  });
});

describe('capabilityTool', () => {
  it('makes a write tool that needs a yes, from the registry entry', () => {
    const tool = capabilityTool(real('MessageController_sendText'));
    expect(tool).toMatchObject({
      name: 'openwa_message_send_text',
      title: 'OpenWA: message send text',
      category: 'openwa',
      risk: 'WRITE',
      confirm: true,
      outward: true,
      listedOn: OPENWA_LISTING,
    });
    expect(Object.keys((tool.inputSchema as { properties: object }).properties)).toEqual(expect.arrayContaining(['account_id', 'chatId', 'text']));
  });

  it('runs its capability as a write, with the checked arguments', async () => {
    context.reason = 'Reply the user approved';
    context.execute.mockResolvedValue({ data: { openwaWrite: evidence('{"messageId":"true_2"}') } });
    const result = await capabilityTool(real('MessageController_sendText')).run(context, { chatId: '919811112222', text: 'Hi' });
    expect(context.execute).toHaveBeenCalledWith(WRITE_DOC, {
      capability: 'MessageController_sendText',
      input_json: '{"chatId":"919811112222","text":"Hi"}',
      reason: 'Reply the user approved',
    });
    expect(result).toMatchObject({ data: { messageId: 'true_2' } });
  });

  it('runs a read tool as a read, needing no yes', async () => {
    const tool = capabilityTool(real('SessionController_findAll'));
    expect(tool).toMatchObject({ risk: 'READ', confirm: false, outward: false });
    context.execute.mockResolvedValue({ data: { openwaRead: evidence('[]') } });
    await tool.run(context, {});
    expect(context.execute.mock.calls[0][0]).toBe(READ_DOC);
  });

  it('refuses arguments the capability does not take before anything runs', async () => {
    await expect(capabilityTool(real('MessageController_sendText')).run(context, { chatId: '919811112222', text: 'Hi', sessionId: 's9' })).rejects.toMatchObject({
      code: 'INVALID_ARGUMENTS',
    });
    expect(context.execute).not.toHaveBeenCalled();
  });

  it('names a capability without a tool name by its operation id', () => {
    const tool = capabilityTool({ ...real('HealthController_check'), op: 'Health_check', tool: null });
    expect(tool.name).toBe('Health_check');
    expect(tool.title).toBe('OpenWA: Health check');
  });
});

describe('OPENWA_CAPABILITY_TOOLS', () => {
  it('is one tool per runnable capability, by its tool name', () => {
    expect(OPENWA_CAPABILITY_TOOLS.map((tool) => tool.name)).toEqual(RUNNABLE.map((c) => c.tool));
  });
});

describe('openwa rules', () => {
  it('lists the tools on the gateway, the OpenWA connector and Tech, and the rule says how to read evidence', () => {
    expect(OPENWA_ENDPOINTS).toEqual([GATEWAY_ENDPOINT, 'openwa', 'tech']);
    expect(OPENWA_LISTING).toEqual(OPENWA_ENDPOINTS);
    expect(OPENWA_RULE).toContain('UNVERIFIED means the history could not be read, never that there are no messages');
  });
});
