import type { ComponentProps } from 'react';
import { screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../testkit';
import { columnValue } from '../mocks/table-stub';
import { callEvent } from '../mocks/call-log.mock';
import type { CrmCallEvent } from '../../src/pages/calls/queries';

const m = vi.hoisted(() => ({
  rows: [] as unknown[],
  variables: [] as unknown[],
  getRowStyle: null as ((row: unknown) => unknown) | null,
}));
vi.mock('@apollo/client/react', async (io) => {
  // One client for every render, as Apollo's provider gives.
  const client = {
    query: async ({ variables }: { variables: unknown }) => {
      m.variables.push(variables);
      return { data: { crmCallEventsTable: { rows: m.rows, total: m.rows.length } } };
    },
  };
  return { ...(await io<typeof import('@apollo/client/react')>()), useApolloClient: () => client };
});
vi.mock('@duncit/table', async (io) => {
  const { StubTable } = await import('../mocks/table-stub');
  const Table = (p: ComponentProps<typeof StubTable> & { getRowStyle?: (row: unknown) => unknown }) => {
    m.getRowStyle = p.getRowStyle ?? null;
    return <StubTable {...p} />;
  };
  return { ...(await io<typeof import('@duncit/table')>()), DuncitTable: Table };
});

import CallEventsPage from '../../src/pages/calls/events';

const warn = (): CrmCallEvent =>
  callEvent({ id: 'ev-2', kind: 'WEBHOOK', level: 'WARN', mode: 'PORTAL', provider: 'TWILIO', message: 'Late webhook', stt_ms: null, llm_first_token_ms: null, tts_first_audio_ms: null, total_ms: null });

beforeEach(() => {
  m.rows = [callEvent(), warn()];
  m.variables = [];
  m.getRowStyle = null;
});

describe('Event Log', () => {
  it('reads the server-paged events newest first', async () => {
    renderWithProviders(<CallEventsPage />);
    await screen.findByTestId('row-ev-1');
    expect(m.variables[0]).toMatchObject({ query: expect.objectContaining({ page: 1 }) });
    expect(screen.getByRole('heading', { level: 1, name: 'Event Log' })).toBeInTheDocument();
  });

  it('shows each event with its level, kind, carrier, latency and call', async () => {
    renderWithProviders(<CallEventsPage />);
    const turn = await screen.findByTestId('row-ev-1');
    expect(within(turn).getByText('Info')).toBeInTheDocument();
    expect(within(turn).getByText('log-1')).toBeInTheDocument();
    expect(within(screen.getByTestId('row-ev-2')).getByText('Warning')).toBeInTheDocument();
    expect(columnValue('kind', callEvent())).toBe('AI turn');
    expect(columnValue('level', warn())).toBe('Warning');
    expect(columnValue('provider', warn())).toBe('Twilio');
    expect(columnValue('mode', warn())).toBe('Portal');
    expect(columnValue('message', warn())).toBe('Late webhook');
    expect(columnValue('total_ms', callEvent())).toBe('STT 120 ms · Model 340 ms · Voice 210 ms · Total 700 ms');
    expect(columnValue('total_ms', warn())).toBe('—');
    expect(columnValue('log_id', warn())).toBe('log-1');
  });

  it('tints warnings and errors and leaves information plain', async () => {
    renderWithProviders(<CallEventsPage />);
    await screen.findByTestId('row-ev-1');
    const style = m.getRowStyle as (row: CrmCallEvent) => { background: string } | undefined;
    expect(style(callEvent())).toBeUndefined();
    const warning = style(warn());
    const error = style(callEvent({ level: 'ERROR' }));
    expect(warning?.background).toMatch(/^rgba\(/);
    expect(error?.background).toMatch(/^rgba\(/);
    expect(warning?.background).not.toBe(error?.background);
  });

  it('says when there are no events yet', async () => {
    m.rows = [];
    renderWithProviders(<CallEventsPage />);
    expect(await screen.findByText('No call events yet.')).toBeInTheDocument();
  });
});
