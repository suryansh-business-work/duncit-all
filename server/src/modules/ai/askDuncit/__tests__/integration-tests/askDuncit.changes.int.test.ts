/**
 * Changes the assistant proposes, against a real database: the person's
 * request reaches the approval card as asked, without the blank fields the
 * model fills in (which overwrote or refused the save), a refusal reads as the
 * person's reason and not as an instruction to the model, and a host can start a
 * pod as a Create Pod draft. Only the MCP pipeline (the tool runner) is replaced.
 */
jest.mock('@microservices/mcp/execute/pipeline', () => ({
  ...jest.requireActual('@microservices/mcp/execute/pipeline'),
  runToolCall: jest.fn(),
}));

import { Types } from 'mongoose';
import { runToolCall } from '@microservices/mcp/execute/pipeline';
import type { McpTool } from '@microservices/mcp/tools/tool.types';
import { askDuncitActions } from '../../actions/askDuncit.actions';
import { AskDuncitActionModel, type IAskDuncitAction } from '../../actions/askDuncitAction.model';
import { AskDuncitConversationModel } from '../../conversation/askDuncitConversation.model';
import { callTool } from '../../mcp/askDuncit.engine';
import { POD_DRAFT_STEPPER, START_POD_DRAFT } from '../../mcp/askDuncit.podDraft';
import { defaultRolePolicy, DEFAULT_CONTEXT, DEFAULT_FEATURES, DEFAULT_GUARD } from '../../settings/askDuncitSettings.defaults';
import { emptyTrace, type TurnContext } from '../../turn/askDuncit.context';
import { dispatchTool, runningTool, toolDefinitions } from '../../turn/askDuncit.tools';

const run = runToolCall as jest.Mock;
const ME = new Types.ObjectId().toString();

const tool = (field: string, name: string, extra: Partial<McpTool> = {}): McpTool =>
  ({ source: 'graphql', field, name, title: name, description: '', category: 'account', kind: 'MUTATION', risk: 'WRITE', confirm: false, outward: false, inputSchema: { type: 'object', properties: {} }, ...extra }) as McpTool;

/** The shape of the real updateMyProfile tool: one required `input` with optional fields. */
const updateProfile = tool('updateMyProfile', 'account_update_my_profile', {
  title: 'Update my profile',
  inputSchema: {
    type: 'object',
    required: ['input'],
    properties: {
      input: {
        type: 'object',
        properties: {
          first_name: { type: 'string' },
          last_name: { type: 'string' },
          bio: { type: 'string' },
          phone_number: { type: 'string' },
          is_pet_owner: { type: 'boolean' },
          profile_links: { type: 'array', items: { type: 'object', properties: { label: { type: 'string' }, url: { type: 'string' } } } },
          address: { type: 'object', properties: { line1: { type: 'string' } } },
        },
      },
    },
  },
});
const myWallet = tool('myWallet', 'finance_my_wallet', { kind: 'QUERY', risk: 'READ', inputSchema: { type: 'object', properties: { filter: { type: 'object', properties: { search: { type: 'string' } } } } } });
const saveDraft = tool('savePodDraft', 'pods_save_pod_draft', {
  title: 'Save pod draft',
  category: 'pods',
  inputSchema: { type: 'object', required: ['input'], properties: { draft_id: { type: 'string' }, input: { type: 'object', required: ['payload'], properties: { payload: { type: 'string' }, pod_title: { type: 'string' }, pod_mode: { type: 'string' }, step: { type: 'integer' } } } } },
});

/** What every read made as the person answers with: by default nothing, so no city is known. */
function turn(role: TurnContext['role'], allowed: McpTool[], requiresApproval = true, data: Record<string, unknown> | null = null): TurnContext {
  return {
    user: { id: ME, roles: ['USER'] },
    role,
    actor: { user_id: ME, role_key: role },
    settings: { enabled: true, kill_switch: false, features: { ...DEFAULT_FEATURES }, context: { ...DEFAULT_CONTEXT }, guard: DEFAULT_GUARD },
    policy: defaultRolePolicy(role),
    trace: emptyTrace(),
    caps: { byName: new Map(allowed.map((t) => [t.name, t])), tools: allowed, canWrite: true, scopes: [], requiresApproval: () => requiresApproval },
    session: {
      catalog: { tools: allowed },
      caller: { apollo: { executeOperation: () => Promise.resolve({ body: { kind: 'single', singleResult: { data } } }) }, user: { id: ME, roles: [] } },
    },
    page: { route: '', entity_type: '', entity_id: '' },
  } as unknown as TurnContext;
}

async function idsFor() {
  const conv = await AskDuncitConversationModel.create({ user_id: ME, role_key: 'MEMBER', title: 'Profile' });
  return { conversationId: String(conv._id), messageId: new Types.ObjectId().toString() };
}

const lastAction = () => AskDuncitActionModel.findOne({ user_id: ME }).sort({ created_at: -1 }).lean<IAskDuncitAction>();

/** What the model sent in production for "Update my name from suryansh srivastava to suryansh sri". */
const whatTheModelSent = {
  input: { first_name: 'Suryansh', last_name: 'Sri', bio: '', phone_number: '', is_pet_owner: false, profile_links: [], address: {} },
};

beforeEach(() => run.mockReset());

describe('a change the person asked for', () => {
  it('reaches the approval card with only what they asked to change', async () => {
    const result = await callTool(turn('MEMBER', [updateProfile]), await idsFor(), updateProfile.name, whatTheModelSent, 'Change my name');
    expect(JSON.parse(result.content)).toMatchObject({ status: 'awaiting_approval' });
    // An explicit "No" is an answer and stays; the blank bio, phone, links and address are gone.
    expect((await lastAction())?.args).toEqual({ input: { first_name: 'Suryansh', last_name: 'Sri', is_pet_owner: false } });
  });

  it('reads dotted names as the object they mean, so the change is not refused', async () => {
    const dotted = { 'input.first_name': 'Suryansh', 'input.last_name': 'Sharma' };
    await callTool(turn('MEMBER', [updateProfile]), await idsFor(), updateProfile.name, dotted, 'Change my name');
    expect((await lastAction())?.args).toEqual({ input: { first_name: 'Suryansh', last_name: 'Sharma' } });
  });

  it('runs at once without the blanks when the role needs no approval', async () => {
    run.mockResolvedValue({ result: {}, outcome: { ok: true, data: { id: ME } } });
    await callTool(turn('MEMBER', [updateProfile], false), await idsFor(), updateProfile.name, whatTheModelSent, 'Change my name');
    expect(run.mock.calls[0][2]).toMatchObject({ input: { first_name: 'Suryansh', last_name: 'Sri', is_pet_owner: false } });
    expect(run.mock.calls[0][2].input).not.toHaveProperty('phone_number');
  });

  it('leaves a read’s arguments as they came', async () => {
    run.mockResolvedValue({ result: {}, outcome: { ok: true, data: [] } });
    await callTool(turn('MEMBER', [myWallet], false), await idsFor(), myWallet.name, { filter: { search: '' } }, 'My wallet');
    expect(run.mock.calls[0][2]).toMatchObject({ filter: { search: '' } });
  });

  it('shows a refusal on the card as the person’s reason, not as an instruction to the model', async () => {
    const message = [
      'Nothing was saved. Duncit refused these values:',
      '- Change your phone number from Contact details.',
      'Ask the user for the corrected values. Never guess, invent or fill in placeholder values; call again once you have them.',
    ].join('\n');
    run.mockResolvedValue({ result: {}, outcome: { ok: false, error: { code: 'BAD_USER_INPUT', message } } });
    const ctx = turn('MEMBER', [updateProfile]);
    await callTool(ctx, await idsFor(), updateProfile.name, { input: { phone_number: '9000000000' } }, 'New phone');
    const done = await askDuncitActions.approve(ctx, (await lastAction()) as IAskDuncitAction);
    expect(done).toMatchObject({ status: 'FAILED', error_code: 'BAD_USER_INPUT', error_message: 'Change your phone number from Contact details.' });
  });
});

describe('a host starting a pod from the chat', () => {
  const named = (ctx: TurnContext) => toolDefinitions(ctx).map((def) => def.function.name);
  const start = async (ctx: TurnContext, args: Record<string, unknown>) => dispatchTool(ctx, await idsFor(), START_POD_DRAFT, JSON.stringify(args));

  it('is offered to a host who may save drafts, and to nobody else', () => {
    expect(named(turn('HOST', [saveDraft]))).toContain(START_POD_DRAFT);
    expect(named(turn('HOST', []))).not.toContain(START_POD_DRAFT);
    expect(named(turn('MEMBER', [saveDraft]))).not.toContain(START_POD_DRAFT);
    expect(runningTool(turn('HOST', [saveDraft]), START_POD_DRAFT, '{}')).toEqual({ name: START_POD_DRAFT, title: 'Start a pod' });
  });

  it('proposes a Create Pod draft with only what the host said, and says where to finish it', async () => {
    const result = await start(turn('HOST', [saveDraft]), { title: '  Saturday badminton ', mode: 'PHYSICAL', pricing: 'NONSENSE', reason: 'Wants a pod' });
    expect(result.content).toContain('awaiting_approval');
    expect(result.content).toMatch(/\/host\/draft-pods$/);
    const action = await lastAction();
    expect(action?.tool).toBe(saveDraft.name);
    const input = (action?.args as { input: Record<string, unknown> }).input;
    expect(input).toMatchObject({ pod_title: 'Saturday badminton', pod_mode: 'PHYSICAL', step: 0 });
    // No city could be read, the pricing was not a real choice and no description was given: none is invented.
    expect(JSON.parse(String(input.payload))).toEqual({ stepper: POD_DRAFT_STEPPER, pod_title: 'Saturday badminton', pod_mode: 'PHYSICAL' });
  });

  it('keeps a free online pod’s description and leaves the mode to the screen when it was not said', async () => {
    await start(turn('HOST', [saveDraft]), { title: 'Open mic', pricing: 'FREE', description: 'Bring a song' });
    const input = ((await lastAction())?.args as { input: Record<string, unknown> }).input;
    expect(input).not.toHaveProperty('pod_mode');
    expect(JSON.parse(String(input.payload))).toEqual({ stepper: POD_DRAFT_STEPPER, pod_title: 'Open mic', pod_description: 'Bring a song', pod_type: 'FREE' });
  });

  it('starts the pod in the city the host has chosen at the top of the app', async () => {
    const lucknow = { me: { selected_location_id: 'loc-lko' }, location: { id: 'loc-lko', location_name: 'Lucknow', city: 'Lucknow' } };
    await start(turn('HOST', [saveDraft], true, lucknow), { title: 'Gomti walk' });
    const input = ((await lastAction())?.args as { input: Record<string, unknown> }).input;
    expect(JSON.parse(String(input.payload))).toMatchObject({ pod_title: 'Gomti walk', location_id: 'loc-lko' });
  });

  it('is refused to a host whose drafts tool was taken away', async () => {
    const result = await start(turn('HOST', []), { title: 'Open mic' });
    expect(JSON.parse(result.content)).toMatchObject({ status: 'denied' });
    expect(await lastAction()).toBeNull();
  });

  it('asks for a title before anything is saved', async () => {
    const result = await start(turn('HOST', [saveDraft]), { title: '   ', mode: 'VIRTUAL' });
    expect(JSON.parse(result.content)).toMatchObject({ status: 'error' });
    expect(await lastAction()).toBeNull();
  });

  it('is refused for anyone who is not a host, even if the model names it', async () => {
    const result = await start(turn('MEMBER', [saveDraft]), { title: 'Open mic' });
    expect(JSON.parse(result.content)).toMatchObject({ status: 'denied' });
    expect(await lastAction()).toBeNull();
  });
});
