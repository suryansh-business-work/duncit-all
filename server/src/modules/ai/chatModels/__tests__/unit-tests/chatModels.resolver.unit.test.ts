import { GraphQLError } from 'graphql';
import type { GraphQLContext } from '@context';
import { chatModelResolvers } from '../../chatModels.resolver';
import { chatModelService } from '../../chatModels.service';

/** Only staff with a model-picking chat read the list; it defaults to chat models. */

jest.mock('../../chatModels.service', () => ({ chatModelService: { providers: jest.fn() } }));
jest.mock('@middleware/rbac', () => ({
  requireRole: jest.fn((ctx: { user?: { roles: string[] } }, roles: string[]) => {
    if (!ctx.user?.roles.some((role) => roles.includes(role))) throw new GraphQLError('Forbidden', { extensions: { code: 'FORBIDDEN' } });
    return ctx.user;
  }),
}));

const providers = jest.mocked(chatModelService.providers);
const ctx = (roles: string[]) => ({ user: { id: 'u1', roles } }) as unknown as GraphQLContext;
const read = chatModelResolvers.Query.aiChatModelProviders;

it('reads chat models when no kind is sent', async () => {
  providers.mockResolvedValueOnce([]);
  await expect(read(null, {}, ctx(['MARKETING_EDITOR']))).resolves.toEqual([]);
  expect(providers).toHaveBeenCalledWith('CHAT');
});

it('passes the kind asked for', async () => {
  await read(null, { kind: 'VISION' as never }, ctx(['CRM_MANAGER']));
  expect(providers).toHaveBeenCalledWith('VISION');
});

it('refuses anyone without a model-picking chat, before reading', () => {
  expect(() => read(null, {}, ctx(['MEMBER']))).toThrow('Forbidden');
  expect(providers).not.toHaveBeenCalled();
});
