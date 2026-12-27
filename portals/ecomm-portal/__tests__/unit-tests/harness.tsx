import type { ReactNode } from 'react';
import { ApolloClient, ApolloLink, InMemoryCache, Observable } from '@apollo/client';
import { ApolloProvider } from '@apollo/client/react';
import { LocalizationProvider } from '@mui/x-date-pickers';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { render } from '@testing-library/react';

type Answer = Record<string, unknown> | Error;

/** Draws part of the console over a server that answers each operation from `answers`. */
export function renderConsole(node: ReactNode, answers: Record<string, Answer>) {
  const link = new ApolloLink((operation) => {
    const answer = answers[operation.operationName ?? ''] ?? new Error(`No answer for ${operation.operationName}`);
    return new Observable((observer) => {
      if (answer instanceof Error) {
        observer.error(answer);
        return;
      }
      observer.next({ data: answer });
      observer.complete();
    });
  });
  const client = new ApolloClient({ link, cache: new InMemoryCache() });
  return render(
    <ApolloProvider client={client}>
      <LocalizationProvider dateAdapter={AdapterDateFns}>{node}</LocalizationProvider>
    </ApolloProvider>,
  );
}
