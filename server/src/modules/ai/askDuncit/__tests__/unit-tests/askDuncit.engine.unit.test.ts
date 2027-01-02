import { askDuncitActions } from '../../actions/askDuncit.actions';
import { callTool } from '../../mcp/askDuncit.engine';

jest.mock('../../actions/askDuncit.actions', () => ({ askDuncitActions: { propose: jest.fn() } }));

const tool = {
  name: 'account_update_profile',
  title: 'Update my profile',
  risk: 'WRITE',
  category: 'account',
  description: 'Update my profile.',
  inputSchema: {
    type: 'object',
    properties: { input: { type: 'object', properties: { first_name: { type: 'string' } } } },
    required: ['input'],
  },
};
const ctx = { caps: { byName: new Map([[tool.name, tool]]), requiresApproval: () => true } } as never;
const ids = { conversationId: 'c1', messageId: 'm1' };
const propose = askDuncitActions.propose as jest.Mock;

describe('callTool on a change', () => {
  beforeEach(() => propose.mockResolvedValue({ _id: 'act1' }));

  it('proposes dotted names as the object they mean', async () => {
    const result = await callTool(ctx, ids, tool.name, { 'input.first_name': 'Asha' }, 'asked');

    expect(propose).toHaveBeenCalledWith(ctx, ids, tool, { input: { first_name: 'Asha' } }, 'asked');
    expect(result.call).toMatchObject({ status: 'AWAITING_APPROVAL', action_id: 'act1' });
  });
});
