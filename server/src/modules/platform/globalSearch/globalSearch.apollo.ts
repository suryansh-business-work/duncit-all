import type { ApolloServer } from '@apollo/server';
import type { GraphQLContext } from '@context';

/**
 * The Apollo server the search runs its reads through, handed over at start-up
 * (index.ts) like Ask Duncit's and the MCP router's, because importing it here
 * would be an import cycle.
 */
let apollo: ApolloServer<GraphQLContext> | null = null;

export function registerGlobalSearchApollo(server: ApolloServer<GraphQLContext>): void {
  apollo = server;
}

export function globalSearchApollo(): ApolloServer<GraphQLContext> {
  if (!apollo) throw new Error('Global search has no Apollo server yet — registerGlobalSearchApollo runs at server start');
  return apollo;
}
