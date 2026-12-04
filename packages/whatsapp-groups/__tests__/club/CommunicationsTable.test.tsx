import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import CommunicationsTable from '../../src/club/CommunicationsTable';
import { CLUB_WHATSAPP_COMMUNICATIONS, type CommunicationRow } from '../../src/club/queries';

const seen = vi.hoisted(() => ({ fetchArgs: [] as unknown[], columns: [] as { field: string; valueGetter?: (row: unknown) => unknown }[], getRowId: null as ((row: { id: string }) => string) | null }));

vi.mock('@duncit/table', async (original) => ({
  ...(await original<typeof import('@duncit/table')>()),
  useApolloTableFetch: (...args: unknown[]) => {
    seen.fetchArgs = args;
    return vi.fn();
  },
  DuncitTable: (props: { columns: typeof seen.columns; ariaLabel: string; emptyText: string; getRowId: (row: { id: string }) => string }) => {
    seen.columns = props.columns;
    seen.getRowId = props.getRowId;
    return <div data-testid="table">{`${props.ariaLabel}|${props.emptyText}`}</div>;
  },
}));

const row = (over: Partial<CommunicationRow> = {}): CommunicationRow => ({
  id: 'm1',
  destination_name: 'Sketchers',
  text: '\n🎨 Lucknow Sketchers\n\nSunday Sketch Walk',
  source: 'AUTOMATION',
  trigger: 'POD_ANNOUNCEMENT',
  initiated_by_name: 'Club automation',
  status: 'SENT',
  error: '',
  event_count: 2,
  created_at: '2026-12-02T10:00:00.000Z',
  ...over,
});

const value = (field: string, data: CommunicationRow) => seen.columns.find((column) => column.field === field)?.valueGetter?.(data);

describe('CommunicationsTable', () => {
  it('pages the club’s own messages from the server', () => {
    renderWithProviders(<CommunicationsTable clubId="c1" />);
    expect(screen.getByTestId('table')).toHaveTextContent('Communication log|Nothing was sent yet.');
    expect(seen.fetchArgs.slice(1)).toEqual([CLUB_WHATSAPP_COMMUNICATIONS, 'clubWhatsappCommunications', { extraVariables: { clubId: 'c1' } }, ['c1']]);
  });

  it('shows the first line of each message, its status with any reason, and when', () => {
    renderWithProviders(<CommunicationsTable clubId="c1" />);
    expect(value('text', row())).toBe('🎨 Lucknow Sketchers');
    expect(value('text', row({ text: '' }))).toBe('POD_ANNOUNCEMENT');
    expect(value('status', row())).toBe('SENT');
    expect(value('status', row({ status: 'SUPPRESSED', error: 'DUPLICATE' }))).toBe('SUPPRESSED · DUPLICATE');
    expect(String(value('created_at', row()))).toMatch(/2026/);
    expect(seen.getRowId?.(row())).toBe('m1');
  });
});
