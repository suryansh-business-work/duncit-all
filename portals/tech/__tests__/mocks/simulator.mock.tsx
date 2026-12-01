import type { ReactElement } from 'react';
import { ApolloClient, ApolloLink, InMemoryCache, Observable } from '@apollo/client';
import { ApolloProvider } from '@apollo/client/react';
import { fireEvent, screen, within } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import { Route, useLocation } from 'react-router';
import { ConfirmProvider, NotifyHost } from '@duncit/dialogs';
import { renderWithProviders } from '../testkit';

/** What the server answers, by operation name: a value, or a function of the variables. Throwing is a refusal. */
export type Answer = Record<string, unknown> | ((variables: any) => Record<string, unknown>);

/** A server that answers by operation name, behind a real client: queries, cache, mutations and polling all run. */
export function fakeServer(answers: Record<string, Answer>) {
  const asked: { name: string; variables: any }[] = [];
  const state = { ...answers };
  const link = new ApolloLink(
    (operation) =>
      new Observable((observer) => {
        const name = operation.operationName ?? '';
        asked.push({ name, variables: operation.variables });
        Promise.resolve()
          .then(() => {
            const answer = state[name];
            if (!answer) throw new Error(`Nobody answers ${name}`);
            return typeof answer === 'function' ? answer(operation.variables) : answer;
          })
          .then(
            (data) => {
              observer.next({ data });
              observer.complete();
            },
            (error) => {
              if (error instanceof GraphQLError) {
                observer.next({ data: null, errors: [error.toJSON()] });
                observer.complete();
              } else observer.error(error);
            },
          );
      }),
  );
  const client = new ApolloClient({ link, cache: new InMemoryCache() });
  return {
    client,
    answers: state,
    /** The variables of every time an operation was asked. */
    calls: (name: string) => asked.filter((entry) => entry.name === name).map((entry) => entry.variables),
  };
}

export type FakeServer = ReturnType<typeof fakeServer>;

/** The server's refusal, with a code. */
export const refuse = (message: string, code = 'CONFLICT') => () => {
  throw new GraphQLError(message, { extensions: { code } });
};

function Where() {
  const { pathname, search } = useLocation();
  return <output data-testid="where">{`${pathname}${search}`}</output>;
}

/** Renders a simulator page as the console does: a client, a confirm dialog, toasts and an address. */
export function renderSimulator(ui: ReactElement, server: FakeServer, { path = '/', at = path }: { path?: string; at?: string } = {}) {
  const page = (
    <ApolloProvider client={server.client}>
      <ConfirmProvider>
        {ui}
        <Where />
        <NotifyHost />
      </ConfirmProvider>
    </ApolloProvider>
  );
  const elsewhere = <Where />;
  return renderWithProviders(ui, {
    initialEntries: [at],
    routes: (
      <>
        <Route path={path} element={page} />
        <Route path="*" element={elsewhere} />
      </>
    ),
  });
}

/** Picks an option of a select by its label. */
export async function pick(label: string | RegExp, option: string | RegExp, container: HTMLElement = document.body) {
  fireEvent.mouseDown(within(container).getByRole('combobox', { name: label }));
  const list = await screen.findByRole('listbox');
  fireEvent.click(within(list).getByRole('option', { name: option }));
}

/** Answers the confirm dialog that is open. */
export async function answerDialog(button: string) {
  const dialog = await screen.findByRole('dialog');
  fireEvent.click(within(dialog).getByRole('button', { name: button }));
}

export const ALL_PERMISSIONS = [
  'simulator.view',
  'simulator.launch',
  'simulator.interact',
  'simulator.automation.execute',
  'simulator.credentials.view_metadata',
  'simulator.credentials.use',
  'simulator.recordings.create',
  'simulator.recordings.view',
  'simulator.video.edit',
  'simulator.logs.view',
  'simulator.logs.security',
];

export const accessAnswer = (permissions: string[] = ALL_PERMISSIONS, is_admin = false) => ({
  mySimulatorAccess: { __typename: 'SimulatorMyAccess', user_id: 'me', actor_kind: 'HUMAN', permissions, is_admin },
});

export const emergencyAnswer = (emergency_stop = false) => ({ simulatorSettings: { __typename: 'SimulatorSettings', emergency_stop } });

export const sessionRow = (over: Record<string, unknown> = {}) => ({
  __typename: 'SimulatorSession',
  id: 's1',
  owner_name: 'Meera Iyer',
  application_name: 'Duncit mWeb',
  environment: 'STAGING',
  device_name: 'Pixel 9',
  mode: 'MANUAL',
  status: 'ACTIVE',
  live: true,
  account_label: 'Host account',
  auth_status: 'AUTHENTICATED',
  created_at: '2026-12-01T09:00:00.000Z',
  ended_at: null,
  ...over,
});

export const workspaceSession = (over: Record<string, unknown> = {}) => ({
  ...sessionRow(),
  owner_id: 'me',
  application_key: 'mweb',
  device_id: 'd1',
  browser: 'CHROMIUM',
  width: 400,
  height: 800,
  touch: false,
  frame: 'PHONE',
  network_profile: 'NONE',
  control: 'HUMAN',
  read_only: false,
  auth_code: '',
  verified_roles: ['HOST'],
  url: 'https://staging.mweb.duncit.com/pods',
  title: 'Pods',
  recording_id: '',
  error_code: '',
  error_message: '',
  close_reason: '',
  ...over,
});

export const liveInfo = (over: Record<string, unknown> = {}) => ({
  __typename: 'SimulatorLiveState',
  url: 'https://staging.mweb.duncit.com/home',
  title: 'Home',
  width: 400,
  height: 800,
  guard_ok: true,
  ...over,
});

export const application = (over: Record<string, unknown> = {}) => ({
  __typename: 'SimulatorApplication',
  id: 'a1',
  key: 'mweb',
  name: 'Duncit mWeb',
  environment: 'STAGING',
  auth_types: ['GUEST', 'PHONE_PASSWORD'],
  device_categories: [],
  ai_allowed: true,
  ...over,
});

export const device = (over: Record<string, unknown> = {}) => ({
  __typename: 'SimulatorDevice',
  id: 'd1',
  name: 'Pixel 9',
  category: 'PHONE',
  width: 412,
  height: 915,
  ...over,
});

export const account = (over: Record<string, unknown> = {}) => ({
  __typename: 'SimulatorAccount',
  id: 'acc1',
  label: 'Host account',
  role_label: 'Host',
  identifier_hint: '98•••••10',
  allowed_operations: ['MANUAL', 'AUTOMATION'],
  status: 'ACTIVE',
  expired: false,
  ...over,
});

export const recordingState = (over: Record<string, unknown> = {}) => ({
  __typename: 'SimulatorRecording',
  id: 'r1',
  title: 'Booking a pod',
  status: 'RECORDING',
  duration_ms: 83_400,
  pause_reason: '',
  error_code: '',
  error_message: '',
  markers: [],
  ...over,
});
