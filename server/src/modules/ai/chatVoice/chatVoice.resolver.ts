import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { STAFF_ROLES } from '@microservices/chat/staff/staffChat.model';
import { transcribeChatAudio, type ChatAudioInput } from './chatVoice.service';

/** Anyone who can sign in to a staff console, and nobody else. */
const CHAT_VOICE_ROLES = [...STAFF_ROLES];

export const chatVoiceResolvers = {
  Mutation: {
    transcribeChatAudio: (_p: unknown, args: { input: ChatAudioInput }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, CHAT_VOICE_ROLES);
      return transcribeChatAudio(args.input, user.id);
    },
  },
};
