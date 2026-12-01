import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { ApolloClient, ApolloLink, InMemoryCache, Observable } from '@apollo/client';
import { ApolloProvider } from '@apollo/client/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { ConfirmProvider, NotifyHost } from '@duncit/dialogs';
import { ColorModeProvider } from '@duncit/shell';
import { typePolicies } from '../src/graphql/cache';

type Variables = Record<string, unknown>;
/** What the API answers one operation with; throwing is the server refusing it. */
export type Answers = Record<string, (variables: Variables) => unknown>;

export interface Call {
  name: string;
  variables: Variables;
}

const SETTINGS = {
  publicAppSettings: {
    __typename: 'PublicAppSettings',
    date_format: 'dd MMM yyyy',
    time_format: 'HH:mm',
    time_zone: 'Asia/Kolkata',
    time_source: 'BROWSER',
    custom_time: null,
    custom_time_set_at: null,
    server_time: '2026-12-01T10:00:00.000Z',
    min_signup_age: 18,
    draft_retention_days: 30,
    happening_nearby_days: 7,
  },
};

/** An API that answers by operation name and remembers what it was asked. */
export function fakeApi(answers: Answers) {
  const calls: Call[] = [];
  const link = new ApolloLink(
    (operation) =>
      new Observable((observer) => {
        const name = operation.operationName ?? '';
        const variables = operation.variables as Variables;
        calls.push({ name, variables });
        const answer = name === 'PublicAppSettings' ? () => SETTINGS : answers[name];
        const timer = setTimeout(() => {
          try {
            if (!answer) throw new Error(`No answer for ${name}`);
            observer.next({ data: answer(variables) as Record<string, unknown> });
          } catch (error: unknown) {
            observer.next({ data: null, errors: [{ message: (error as Error).message }] } as never);
          }
          observer.complete();
        }, 0);
        return () => clearTimeout(timer);
      })
  );
  const client = new ApolloClient({ link, cache: new InMemoryCache({ typePolicies }) });
  /** The last variables an operation was sent with. */
  const sent = (name: string): Variables | undefined => [...calls].reverse().find((call) => call.name === name)?.variables;
  const count = (name: string): number => calls.filter((call) => call.name === name).length;
  return { client, calls, sent, count };
}

function Where() {
  const { pathname, search } = useLocation();
  return <output data-testid="where">{`${pathname}${search}`}</output>;
}

interface Options {
  answers?: Answers;
  at?: string;
  /** The pattern the screen is mounted at, for one that reads its path. */
  path?: string;
}

/** A screen inside everything the console gives it, with the API answering by operation name. */
export function renderPage(ui: ReactElement, { answers = {}, at = '/', path = '*' }: Options = {}) {
  const api = fakeApi(answers);
  const view = render(
    <ApolloProvider client={api.client}>
      <ColorModeProvider>
        <LocalizationProvider dateAdapter={AdapterDateFns}>
          <ConfirmProvider>
            <MemoryRouter initialEntries={[at]}>
              <Routes>
                <Route path={path} element={ui} />
                <Route path="*" element={null} />
              </Routes>
              <Where />
            </MemoryRouter>
            <NotifyHost />
          </ConfirmProvider>
        </LocalizationProvider>
      </ColorModeProvider>
    </ApolloProvider>
  );
  return { ...view, ...api };
}
