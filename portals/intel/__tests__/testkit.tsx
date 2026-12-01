import type { ReactElement, ReactNode } from 'react';
import { render } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter, Routes } from 'react-router';
import { CHAT_THEME, ColorModeProvider, OPENAI_MODEL_OPTIONS, type ChatTheme, type ModelView } from '@duncit/shell';
import type { IntelBootstrap, IntelConnector, IntelSyncProgress, OpenAiModelKind } from '@duncit/gql-types';

interface Options {
  mocks?: MockedResponse[];
  initialEntries?: string[];
  routes?: ReactNode;
}

/** Renders inside the providers every Intel screen relies on: Apollo (mocked), theme and an in-memory router. */
export function renderWithProviders(ui: ReactElement, options: Options = {}) {
  const { mocks = [], initialEntries = ['/'], routes } = options;
  return render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      <ColorModeProvider>
        <MemoryRouter initialEntries={initialEntries}>{routes ? <Routes>{routes}</Routes> : ui}</MemoryRouter>
      </ColorModeProvider>
    </MockedProvider>
  );
}

export const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

/** What the Tech portal knows about one model. */
export function modelView(over: Partial<ModelView> & { id: string }): ModelView & { __typename: 'OpenAiModel' } {
  return {
    __typename: 'OpenAiModel',
    kinds: ['CHAT', 'VISION'],
    enabled: true,
    available: true,
    reasoning: false,
    efforts: [],
    effort: '',
    default_effort: '',
    input_per_1m: 2.5,
    output_per_1m: 10,
    per_minute: null,
    per_1m_chars: null,
    high_cost: false,
    times_default: null,
    shutdown_date: null,
    successor: null,
    warnings: [],
    ...over,
  };
}

/** The models the Tech portal switched on for one kind of work. */
export const modelOptions = (kind: OpenAiModelKind, default_model: string, options: ModelView[]) => ({
  request: { query: OPENAI_MODEL_OPTIONS, variables: { kind } },
  result: { data: { openAiModelOptions: { __typename: 'OpenAiModelOptions', kind, default_model, options } } },
  maxUsageCount: 10,
});

/** A healthy, scheduled connector; pass what a test needs different. */
export function connectorFixture(over: Partial<IntelConnector> = {}): IntelConnector {
  const now = new Date().toISOString();
  return {
    __typename: 'IntelConnector', id: 'k1', kind: 'MONGODB', name: 'Staging database', environment: 'STAGING', env_entry_id: 'e1', env_entry_name: 'Duncit database', enabled: true,
    config: '{"database":"","collection_mode":"AUTO","collections":[],"excluded_collections":[],"access_mode":"READ_ONLY"}', tools: [], status: 'OK', sync_paused: false, last_sync_at: now, last_success_at: now,
    last_error: '', indexed_count: 3, schedule: 'ON', next_sync_at: null, setup_needed: '', created_at: now, updated_at: now, ...over,
  };
}

/** A sync that is 42% done; pass what a test needs different. */
export const syncProgress = (over: Partial<IntelSyncProgress> = {}): IntelSyncProgress => ({
  __typename: 'IntelSyncProgress', run_id: 'r1', connector_id: 'k1', kind: 'MONGODB', status: 'RUNNING', percent: 42, stage: 'READING', item: 'pods', started_at: null,
  stats: { __typename: 'IntelSyncStats', seen: 14, indexed: 12, unchanged: 1, failed: 1, deleted: 0 }, ...over,
});

/** How the signed-in person likes their own messages, as the server keeps it. */
export const chatTheme = (theme: ChatTheme = 'SOFT') => ({
  request: { query: CHAT_THEME },
  result: { data: { chatTheme: theme } },
  maxUsageCount: 5,
});

/** A bootstrap for an admin by default; pass overrides for other people. */
export function bootstrap(overrides: Partial<IntelBootstrap> = {}, me: Partial<IntelBootstrap['me']> = {}): IntelBootstrap {
  return {
    __typename: 'IntelBootstrap',
    app_title: 'Duncit Intel',
    description: 'Internal BI',
    default_environment: 'STAGING',
    default_model: 'gpt-4o',
    pending_approvals: 0,
    upload_max_mb: 100,
    upload_types: ['application/pdf', 'image/png', 'text/plain'],
    models: [
      { __typename: 'IntelModelOption', id: 'gpt-4o', label: 'GPT-4o', enabled: true, is_default: true, details: null },
      { __typename: 'IntelModelOption', id: 'gpt-4o-mini', label: 'GPT-4o mini', enabled: true, is_default: false, details: null },
    ],
    deep_think_model: null,
    sources: [
      { __typename: 'IntelSourceCard', source: 'MONGODB', state: 'CONNECTED', connectors: 1, indexed: 12, last_sync_at: new Date().toISOString(), detail: 'documents' },
      { __typename: 'IntelSourceCard', source: 'MCP', state: 'ERROR', connectors: 1, indexed: 30, last_sync_at: null, detail: 'tools' },
      { __typename: 'IntelSourceCard', source: 'SLACK', state: 'DISCONNECTED', connectors: 0, indexed: 0, last_sync_at: null, detail: 'documents' },
    ],
    me: { __typename: 'IntelMe', user_id: 'admin-1', level: 'ADMIN', can_admin: true, can_super: false, environments: ['STAGING', 'PRODUCTION'], sources: ['MONGODB', 'MCP', 'GITHUB', 'SLACK', 'GMAIL', 'MEDIA'], can_request_writes: true, ...me },
    ...overrides,
  };
}
