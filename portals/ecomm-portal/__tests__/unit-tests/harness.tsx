import type { ReactNode } from 'react';
import { ApolloClient, ApolloLink, InMemoryCache, Observable } from '@apollo/client';
import { ApolloProvider } from '@apollo/client/react';
import { LocalizationProvider } from '@mui/x-date-pickers';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { render } from '@testing-library/react';
import { ConfirmProvider, NotifyHost } from '@duncit/dialogs';
import { MemoryRouter } from 'react-router';

type Answer = Record<string, unknown> | Error;

/** Draws part of the console, at an address, over a server that answers each operation from `answers`. */
export function renderConsole(node: ReactNode, answers: Record<string, Answer>, path = '/') {
  const asked: { name: string; variables: Record<string, unknown> }[] = [];
  const link = new ApolloLink((operation) => {
    asked.push({ name: operation.operationName ?? '', variables: operation.variables });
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
  const view = render(
    <ApolloProvider client={client}>
      <LocalizationProvider dateAdapter={AdapterDateFns}>
        <MemoryRouter initialEntries={[path]}>
          <ConfirmProvider>{node}</ConfirmProvider>
        </MemoryRouter>
        <NotifyHost />
      </LocalizationProvider>
    </ApolloProvider>,
  );
  return { ...view, asked: (name: string) => asked.filter((operation) => operation.name === name).map((operation) => operation.variables) };
}
