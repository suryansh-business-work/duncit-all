import { act } from '@testing-library/react';
import { vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { NotifyHost } from '@duncit/dialogs';
import { WA_POLL_MS } from '@duncit/utils';
import {
  WA_ACCOUNTS,
  WA_ADD_ACCOUNT,
  WA_CANCEL_LINKING,
  WA_CONNECT,
  WA_DISCONNECT,
  WA_ENGINES,
  WA_LOGOUT,
  WA_PAIRING_CODE,
  WA_QR,
  type WaAccount,
} from '@/components/wa-shared/waAccounts.gql';
import WhatsAppAccounts from '@/pages/tools/whatsapp/accounts';
import { useWaAccounts } from '@/pages/tools/whatsapp/accounts/useWaAccounts';
import { renderWithApollo } from '../helpers/renderWithApollo';
import { waAccount } from './fixtures';

/** A gateway the accounts panel talks to: one list of accounts, changed by what the panel does. */
export interface AccountsServer {
  accounts: (WaAccount & { __typename: 'WaConnection' })[];
  qr: string | null;
  /** Answers the list with this failure instead. */
  listError: string | null;
  /** Operations refused, by the name of their field. */
  refuse: Partial<Record<'waConnect' | 'waAddAccount' | 'waDisconnect' | 'waLogout' | 'waCancelLinking' | 'waPairingCode', string>>;
  /** What a started account becomes. */
  startsAs: Partial<WaAccount>;
  /** Whether this stack runs the Baileys gateway, which can create groups; null: the engines cannot be read. */
  baileys: boolean | null;
  calls: { field: string; variables: Record<string, unknown> }[];
}

type Variables = Record<string, unknown>;
type Change = (server: AccountsServer, id: string, variables: Variables) => unknown;

function patch(server: AccountsServer, id: string, change: Partial<WaAccount>) {
  server.accounts = server.accounts.map((account) => (account.id === id ? { ...account, ...change } : account));
  return server.accounts.find((account) => account.id === id);
}

const CHANGES: Record<string, { query: MockedResponse['request']['query']; change: Change }> = {
  waConnect: { query: WA_CONNECT, change: (server, id) => patch(server, id, { status: 'CONNECTING', last_error: null, ...server.startsAs }) },
  waAddAccount: {
    query: WA_ADD_ACCOUNT,
    change: (server, _id, variables) => {
      const engine = typeof variables.engine === 'string' ? variables.engine : 'whatsapp-web.js';
      const free = server.accounts.find((account) => !account.is_linked);
      if (free) return patch(server, free.id, { status: 'CONNECTING', engine });
      const added = waAccount({ id: `new${server.accounts.length}`, status: 'CONNECTING', engine });
      server.accounts = [...server.accounts, added];
      return added;
    },
  },
  waDisconnect: { query: WA_DISCONNECT, change: (server, id) => patch(server, id, { status: 'DISCONNECTED', connected_at: null }) },
  waLogout: {
    query: WA_LOGOUT,
    change: (server, id) => {
      const gone = { ...patch(server, id, { status: 'DISCONNECTED', phone: null, name: null, is_linked: false, connected_at: null }) };
      if (id !== 'default') server.accounts = server.accounts.filter((account) => account.id !== id);
      return gone;
    },
  },
  waCancelLinking: {
    query: WA_CANCEL_LINKING,
    change: (server, id) => {
      server.accounts = server.accounts.filter((account) => account.id !== id);
      return true;
    },
  },
  waPairingCode: { query: WA_PAIRING_CODE, change: () => 'ABCD1234' },
};

const FOREVER = { maxUsageCount: Number.POSITIVE_INFINITY };

function changeMock(server: AccountsServer, field: keyof AccountsServer['refuse']): MockedResponse {
  const { query, change } = CHANGES[field];
  return {
    request: { query, variables: () => true },
    result: (variables: Variables = {}) => {
      server.calls.push({ field, variables });
      const message = server.refuse[field];
      if (message) return { errors: [{ message }] };
      return { data: { [field]: change(server, String(variables.account_id ?? 'default'), variables) } };
    },
    ...FOREVER,
  };
}

export function accountsServer(accounts: AccountsServer['accounts'], extra: Partial<AccountsServer> = {}) {
  const server: AccountsServer = { accounts, qr: null, listError: null, refuse: {}, startsAs: {}, baileys: false, calls: [], ...extra };
  const mocks: MockedResponse[] = [
    {
      request: { query: WA_ACCOUNTS, variables: () => true },
      result: () => (server.listError ? { errors: [{ message: server.listError }] } : { data: { waAccounts: server.accounts } }),
      ...FOREVER,
    },
    {
      request: { query: WA_QR, variables: () => true },
      result: (variables: Variables = {}) => {
        server.calls.push({ field: 'waQr', variables });
        return { data: { waQr: { __typename: 'WaQr', qr_code: server.qr, status: 'CONNECTING' } } };
      },
      ...FOREVER,
    },
    {
      request: { query: WA_ENGINES },
      result: () =>
        server.baileys === null
          ? { errors: [{ message: 'The engines could not be read.' }] }
          : {
              data: {
                waEngines: [
                  { __typename: 'WaEngineOption', id: 'whatsapp-web.js', available: true },
                  { __typename: 'WaEngineOption', id: 'baileys', available: server.baileys },
                ],
              },
            },
      ...FOREVER,
    },
    ...(Object.keys(CHANGES) as (keyof AccountsServer['refuse'])[]).map((field) => changeMock(server, field)),
  ];
  const called = (field: string) => server.calls.filter((call) => call.field === field).map((call) => call.variables);
  return { server, mocks, called };
}

function Panel() {
  const wa = useWaAccounts();
  return wa.loading ? null : <WhatsAppAccounts wa={wa} />;
}

export function renderAccounts(accounts: AccountsServer['accounts'], extra: Partial<AccountsServer> = {}) {
  const fake = accountsServer(accounts, extra);
  renderWithApollo(
    <>
      <Panel />
      <NotifyHost />
    </>,
    fake.mocks,
  );
  return fake;
}

// One poll interval per act: a single long jump resolves dozens of polls in one React batch and trips
// the nested-update limit.
export const advance = async (ms: number) => {
  for (let elapsed = 0; elapsed < ms; elapsed += WA_POLL_MS) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(Math.min(WA_POLL_MS, ms - elapsed));
    });
  }
};
