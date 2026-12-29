import { ApolloClient, ApolloLink, InMemoryCache, Observable } from '@apollo/client';
import { PUBLIC_LOCALES, PUBLIC_NAMESPACE_TRANSLATIONS, PUBLIC_TRANSLATIONS } from '@duncit/app-settings';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchFullCopyAfterHydration } from '../app/ssr-copy';

/** A client that records every operation it sends, answering each with no rows. */
function recordingClient() {
  const sent: string[] = [];
  const link = new ApolloLink((operation) => {
    sent.push(operation.operationName ?? '');
    return new Observable((observer) => {
      observer.next({ data: { publicTranslations: [], publicLocales: [] } });
      observer.complete();
    });
  });
  return { sent, client: new ApolloClient({ link, cache: new InMemoryCache() }) };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('fetchFullCopyAfterHydration', () => {
  it.each([
    ['the narrowed catalogue', PUBLIC_NAMESPACE_TRANSLATIONS, { locale: 'en', namespaces: ['ecommStore'] }, 'PublicNamespaceTranslations'],
    ['the whole catalogue of an older server', PUBLIC_TRANSLATIONS, { locale: 'en' }, 'PublicTranslations'],
  ])('asks again for %s, and for nothing else', async (_case, query, variables, name) => {
    const { sent, client } = recordingClient();
    const subscriptions = [
      client.watchQuery({ query, variables }).subscribe(() => undefined),
      client.watchQuery({ query: PUBLIC_LOCALES }).subscribe(() => undefined),
    ];
    await vi.advanceTimersByTimeAsync(0);
    sent.length = 0;

    fetchFullCopyAfterHydration(client);
    await vi.advanceTimersByTimeAsync(1000);

    expect(sent).toEqual([name]);
    subscriptions.forEach((subscription) => subscription.unsubscribe());
  });

  it('asks for nothing once it has been cancelled', async () => {
    const { sent, client } = recordingClient();
    const subscription = client
      .watchQuery({ query: PUBLIC_NAMESPACE_TRANSLATIONS, variables: { locale: 'en', namespaces: ['ecommStore'] } })
      .subscribe(() => undefined);
    await vi.advanceTimersByTimeAsync(0);
    sent.length = 0;

    fetchFullCopyAfterHydration(client)();
    await vi.advanceTimersByTimeAsync(1000);

    expect(sent).toEqual([]);
    subscription.unsubscribe();
  });
});
