import { GraphQLError } from 'graphql';
import type { GraphQLContext } from '@context';
import { STAFF_ROLES } from '@microservices/chat/staff/staffChat.model';
import { chatVoiceResolvers } from '../../chatVoice.resolver';
import { transcribeChatAudio } from '../../chatVoice.service';

/** Only staff can have a chat recording read, and it is read as them. */

jest.mock('../../chatVoice.service', () => ({ transcribeChatAudio: jest.fn() }));
jest.mock('@microservices/chat/staff/staffChat.model', () => ({ STAFF_ROLES: ['SUPER_ADMIN', 'CRM_MANAGER'] }));
jest.mock('@middleware/rbac', () => ({
  requireRole: jest.fn((ctx: { user?: { roles: string[] } }, roles: string[]) => {
    if (!ctx.user?.roles.some((role) => roles.includes(role))) throw new GraphQLError('Forbidden', { extensions: { code: 'FORBIDDEN' } });
    return ctx.user;
  }),
}));

const mockTranscribe = jest.mocked(transcribeChatAudio);
const ctx = (roles: string[]) => ({ user: { id: 'u7', roles } }) as unknown as GraphQLContext;
const run = chatVoiceResolvers.Mutation.transcribeChatAudio;
const input = { audio_base64: 'AAA', mime: 'audio/webm' };

it('reads the recording for a staff member, as them', async () => {
  mockTranscribe.mockResolvedValueOnce({ text: 'hello' });
  await expect(run(null, { input }, ctx([STAFF_ROLES[1]]))).resolves.toEqual({ text: 'hello' });
  expect(mockTranscribe).toHaveBeenCalledWith(input, 'u7');
});

it('refuses anyone who is not staff, before reading', () => {
  expect(() => run(null, { input }, ctx(['MEMBER']))).toThrow('Forbidden');
  expect(mockTranscribe).not.toHaveBeenCalled();
});
