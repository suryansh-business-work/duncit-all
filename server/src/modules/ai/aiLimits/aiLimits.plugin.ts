import type { ApolloServerPlugin } from '@apollo/server';
import type { GraphQLContext } from '@context';
import { currentRefusal } from './aiLimits.guard';

/** The key the refusal travels under, on the response and on its first error. */
export const AI_LIMIT_EXTENSION = 'ai_limit';

/**
 * Tell the client why AI said no, whatever the feature did about it.
 *
 * Some features raise the refusal, some fall back to a mechanical answer and
 * some report it under a code of their own. Putting it on every response that
 * met one is what lets each app show the same "limit reached, request more"
 * dialog without every AI screen knowing about limits. It only adds to the
 * response, so an app from before this ignores it and shows the message.
 */
export const aiLimitPlugin: ApolloServerPlugin<GraphQLContext> = {
  async requestDidStart() {
    return {
      async willSendResponse({ response }) {
        const refusal = currentRefusal();
        if (!refusal || response.body.kind !== 'single') return;
        const result = response.body.singleResult;
        result.extensions = { ...result.extensions, [AI_LIMIT_EXTENSION]: refusal };
        const [first, ...rest] = result.errors ?? [];
        if (first) result.errors = [{ ...first, extensions: { ...first.extensions, [AI_LIMIT_EXTENSION]: refusal } }, ...rest];
      },
    };
  },
};
