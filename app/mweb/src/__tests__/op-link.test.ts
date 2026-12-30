/** The shared test link: what a handler throws reaches the caller as a GraphQL error. */
import { ApolloClient, InMemoryCache, gql } from '@apollo/client';
import { CombinedGraphQLErrors } from '@apollo/client/errors';
import { GraphQLError } from 'graphql';
import { describe, expect, it } from 'vitest';
import { opLink } from './op-link';

const PING = gql`
  query Ping {
    ping
  }
`;

async function failureOf(thrown: unknown) {
  const { link } = opLink({
    Ping: () => {
      throw thrown;
    },
  });
  const client = new ApolloClient({ link, cache: new InMemoryCache() });
  const error = await client.query({ query: PING, fetchPolicy: 'no-cache' }).then(
    () => null,
    (e: unknown) => e,
  );
  return (error as InstanceType<typeof CombinedGraphQLErrors>).errors[0];
}

describe('opLink', () => {
  it('keeps the extensions of a GraphQLError', async () => {
    const refused = new GraphQLError('No.', { extensions: { code: 'UNAUTHENTICATED' } });
    await expect(failureOf(refused)).resolves.toMatchObject({
      message: 'No.',
      extensions: { code: 'UNAUTHENTICATED' },
    });
  });

  it('turns an Error, or anything else thrown, into its message', async () => {
    await expect(failureOf(new Error('offline'))).resolves.toMatchObject({ message: 'offline' });
    await expect(failureOf('plain text')).resolves.toMatchObject({ message: 'plain text' });
  });
});
