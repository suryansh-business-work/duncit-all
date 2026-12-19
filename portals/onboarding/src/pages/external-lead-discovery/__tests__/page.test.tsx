/** The whole page: the address bar decides the tab and the open centre; the panels and the centre's own actions hang off it. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import { Route, Routes, useLocation } from 'react-router';
import { PUBLIC_FEATURE_FLAGS } from '@duncit/app-settings';
import type { NetworkOptions } from '@duncit/strategic-network';
import { anchor, show, t } from './kit';
import { rows } from './table-mock';
import { SAVE_STRATEGIC_SHORTLIST, START_STRATEGIC_RESEARCH, STRATEGIC_ANCHOR_NAME, STRATEGIC_SCHEDULES, STRATEGIC_SETTINGS, STRATEGIC_SHORTLISTS } from '../queries';

const seen = vi.hoisted(() => ({ cleared: vi.fn(), mounts: 0 }));

vi.mock('@duncit/table', async (load) => ({ ...(await load<object>()), ...(await import('./table-mock')).tableMock }));
vi.mock('@duncit/strategic-network', async (load) => {
  const { useState } = await import('react');
  // The network has its own tests; here only what this page hands it matters.
  function StrategicNetwork({ anchorId, toolbar, bulkActions, onAnchor }: Readonly<NetworkOptions & { anchorId: string }>) {
    useState(() => (seen.mounts += 1));
    return (
      <div data-testid="network" data-anchor={anchorId}>
        {toolbar}
        {bulkActions?.(['venue-1', 'venue-2'], seen.cleared)}
        <button type="button" onClick={() => onAnchor?.('venue 1')}>
          research around the venue
        </button>
      </div>
    );
  }
  return { ...(await load<object>()), StrategicNetwork };
});

const { default: ExternalLeadDiscoveryPage } = await import('../ExternalLeadDiscoveryPage');
const { emptyResearchForm, toResearchInput } = await import('../research-form/research.types');

const Address = () => {
  const { pathname, search } = useLocation();
  return <output data-testid="address">{pathname + search}</output>;
};
const open = (at: string, mocks: MockedResponse[] = []) =>
  show(
    <>
      <Routes>
        <Route path="/external-lead-discovery" element={<ExternalLeadDiscoveryPage />} />
        <Route path="/external-lead-discovery/:tab" element={<ExternalLeadDiscoveryPage />} />
      </Routes>
      <Address />
    </>,
    mocks,
    at
  );
const address = () => screen.getByTestId('address').textContent;
const named: MockedResponse = {
  request: { query: STRATEGIC_ANCHOR_NAME, variables: { id: 'host-1' } },
  result: { data: { strategicEntity: { __typename: 'StrategicEntity', id: 'host-1', name: 'Asha Pottery' } } },
};
const flag = (enabled: boolean): MockedResponse => ({
  request: { query: PUBLIC_FEATURE_FLAGS },
  result: { data: { publicFeatureFlags: [{ __typename: 'PublicFeatureFlag', key: 'external_lead_discovery', enabled }] } },
});
const NETWORK = '/external-lead-discovery/hosts?anchor=host-1';

beforeEach(() => {
  vi.clearAllMocks();
  seen.mounts = 0;
  rows.current = [anchor()];
});

describe('ExternalLeadDiscoveryPage', () => {
  it('has exactly the three tabs and opens on Hosts', () => {
    open('/external-lead-discovery');
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Hosts', 'Venues', 'Communities']);
    expect(screen.getByRole('tab', { name: 'Hosts' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('region', { name: 'Hosts' })).toHaveAttribute('data-table-id', 'onboarding.strategic-anchors.HOST');
  });

  it('says when new research is switched off, and still lists what there is', async () => {
    open('/external-lead-discovery', [flag(false)]);
    expect(screen.queryByTestId('discovery-off')).toBeNull();
    expect(await screen.findByTestId('discovery-off')).toHaveTextContent(t('strategic.nearby.discovery.offBody'));
    expect(screen.getByTestId('row-host-1')).toBeInTheDocument();
  });

  it('says nothing about the switch while it is on', async () => {
    open(NETWORK, [named, flag(true)]);
    expect(await screen.findByTestId('strategic-start')).toBeInTheDocument();
    expect(screen.queryByTestId('discovery-off')).toBeNull();
  });

  it('puts the tab in the address bar', () => {
    open('/external-lead-discovery');
    fireEvent.click(screen.getByRole('tab', { name: 'Communities' }));
    expect(address()).toBe('/external-lead-discovery/communities');
    expect(screen.getByRole('region', { name: 'Communities' })).toHaveAttribute('data-table-id', 'onboarding.strategic-anchors.COMMUNITY');
  });

  it('goes home from a tab that does not exist', () => {
    open('/external-lead-discovery/brands');
    expect(address()).toBe('/external-lead-discovery');
  });

  it('opens a centre, moves the centre to a partner it found, and goes back to the tab', () => {
    open('/external-lead-discovery/hosts');
    fireEvent.click(screen.getByTestId('anchor-open-host-1'));
    expect(address()).toBe(NETWORK);
    expect(screen.queryByRole('tab')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'research around the venue' }));
    expect(address()).toBe('/external-lead-discovery/hosts?anchor=venue%201');
    expect(screen.getByTestId('network')).toHaveAttribute('data-anchor', 'venue 1');
    fireEvent.click(screen.getByTestId('strategic-back'));
    expect(address()).toBe('/external-lead-discovery/hosts');
    expect(screen.getAllByRole('tab')).toHaveLength(3);
  });

  it('opens a centre from its repeating research', async () => {
    const schedule = { __typename: 'StrategicSchedule', id: 's1', anchor_id: 'host-9', anchor_name: 'Neel Art', every_days: 7, next_run_at: '2026-12-25T10:00:00.000Z', last_error: '' };
    open('/external-lead-discovery/hosts', [{ request: { query: STRATEGIC_SCHEDULES }, result: { data: { strategicSchedules: [schedule] } } }]);
    fireEvent.click(screen.getByTestId('strategic-open-schedules'));
    fireEvent.click(await screen.findByRole('button', { name: 'Neel Art' }));
    expect(address()).toBe('/external-lead-discovery/hosts?anchor=host-9');
    await waitFor(() => expect(screen.queryByTestId('schedule-s1')).toBeNull());
  });

  it('opens and closes the weights', async () => {
    const weights = { __typename: 'StrategicWeights', category: 25, proximity: 20, events: 20, pricing: 15, capacity: 10, contact: 10, version: 1 };
    open('/external-lead-discovery', [{ request: { query: STRATEGIC_SETTINGS }, result: { data: { strategicSettings: weights } } }]);
    fireEvent.click(screen.getByTestId('strategic-open-weights'));
    expect(await screen.findByTestId('weights-save')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: t('strategic.close') }));
    await waitFor(() => expect(screen.queryByTestId('weights-save')).toBeNull());
  });
});

describe('AnchorNetwork', () => {
  it('starts a research here and reads the network afresh to follow it', async () => {
    const input = toResearchInput(emptyResearchForm());
    open(NETWORK, [
      named,
      {
        request: { query: START_STRATEGIC_RESEARCH, variables: { anchor_ids: ['host-1'], input } },
        result: { data: { startStrategicResearch: [{ __typename: 'StrategicJob', id: 'job-1', anchor_id: 'host-1' }] } },
      },
    ]);
    expect(screen.queryByTestId('strategic-start')).toBeNull();
    fireEvent.click(await screen.findByTestId('strategic-start'));
    expect(seen.mounts).toBe(1);
    fireEvent.click(screen.getByTestId('research-submit'));
    await waitFor(() => expect(seen.mounts).toBe(2));
    expect(address()).toBe(NETWORK);
    await waitFor(() => expect(screen.queryByTestId('research-submit')).toBeNull());
  });

  it('starts nothing when the form is closed', async () => {
    open(NETWORK, [named]);
    fireEvent.click(await screen.findByTestId('strategic-start'));
    fireEvent.click(screen.getByRole('button', { name: t('strategic.cancel') }));
    await waitFor(() => expect(screen.queryByTestId('research-submit')).toBeNull());
    expect(seen.mounts).toBe(1);
  });

  const saving = (result: MockedResponse['result']): MockedResponse => ({
    request: { query: SAVE_STRATEGIC_SHORTLIST, variables: { input: { name: 'January', note: '', anchor_id: 'host-1', entity_ids: ['venue-1', 'venue-2'] } } },
    result,
  });
  const shortlist = () => {
    fireEvent.click(screen.getByRole('button', { name: t('strategic.shortlist.save', { count: 2 }) }));
    fireEvent.change(screen.getByTestId('shortlist-name'), { target: { value: 'January' } });
    fireEvent.click(screen.getByTestId('shortlist-submit'));
  };

  it('keeps the ticked partners as a shortlist and clears the ticks', async () => {
    open(NETWORK, [named, saving({ data: { saveStrategicShortlist: { __typename: 'StrategicShortlist', id: 'l1' } } })]);
    shortlist();
    expect(await screen.findByText(t('strategic.shortlist.saved'))).toBeInTheDocument();
    expect(seen.cleared).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByTestId('shortlist-submit')).toBeNull());
  });

  it('keeps the ticks and the form when the shortlist is refused, until it is closed', async () => {
    open(NETWORK, [named, saving({ errors: [new GraphQLError('Name already used')] })]);
    shortlist();
    expect(await screen.findByText('Name already used')).toBeInTheDocument();
    expect(seen.cleared).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: t('strategic.cancel') }));
    await waitFor(() => expect(screen.queryByTestId('shortlist-submit')).toBeNull());
  });

  it('opens and closes the shortlists of this centre', async () => {
    open(NETWORK, [named, { request: { query: STRATEGIC_SHORTLISTS, variables: { anchor_id: 'host-1' } }, result: { data: { strategicShortlists: [] } } }]);
    fireEvent.click(screen.getByTestId('strategic-shortlists'));
    expect(await screen.findByText(t('strategic.shortlist.empty'))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: t('strategic.close') }));
    await waitFor(() => expect(screen.queryByText(t('strategic.shortlist.empty'))).toBeNull());
  });
});
