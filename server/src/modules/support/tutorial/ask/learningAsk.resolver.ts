import type { GraphQLContext } from '@context';
import { requireAuth } from '@middleware/rbac';
import { learningAskService } from './learningAsk.service';

/**
 * Ask AI on the Learning platform. Any signed-in person may call these; WHAT they
 * may ask about is the service's decision, made from their roles on every call
 * (the portals whose videos they may watch), never from anything the client sends.
 */
export const learningAskResolvers = {
  Query: {
    learningAiThread: (_p: unknown, args: unknown, ctx: GraphQLContext) => learningAskService.thread(requireAuth(ctx), args),
  },
  Mutation: {
    askLearningAi: (_p: unknown, args: { input: unknown }, ctx: GraphQLContext) => learningAskService.ask(requireAuth(ctx), args.input),
    clearLearningAiThread: (_p: unknown, args: { thread_id: unknown }, ctx: GraphQLContext) => learningAskService.clear(requireAuth(ctx), args.thread_id),
  },
};
