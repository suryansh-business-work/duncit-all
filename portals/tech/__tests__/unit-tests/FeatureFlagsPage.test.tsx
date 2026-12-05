import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { renderWithProviders } from '../testkit';
import { CREATE_FLAG, UPDATE_FLAG } from '../../src/pages/feature-flags-page/queries';
import {
  createFlagMock,
  deleteFlagMock,
  makeFeatureFlagRow,
  setFlagMock,
  updateFlagMock,
} from '../mocks/feature-flag.mock';

const m = vi.hoisted(() => ({
  notifyError: vi.fn(),
  confirmMock: vi.fn(),
  refetchSpy: vi.fn(),
  assignRefetch: true,
}));
vi.mock('@duncit/dialogs', () => ({ notifyError: m.notifyError, useConfirm: () => m.confirmMock }));
// The table's server fetch is irrelevant here (the child table is stubbed), so
// stub the fetch hook; the four mutations run for real against MockedProvider.
vi.mock('@duncit/table', () => ({ useApolloTableFetch: () => vi.fn() }));

// Rows are referenced inside the stubbed child (deferred), so a typed factory
// call at module scope is safe under vitest's vi.mock hoisting.
const rowOn = makeFeatureFlagRow({ id: 'f1', key: 'alpha', name: 'Alpha', description: 'a', enabled: true });
const rowOff = makeFeatureFlagRow({
  id: 'f2',
  key: 'beta',
  name: 'Beta',
  description: null as unknown as string,
  enabled: false,
});
const systemRow = makeFeatureFlagRow({ id: 'f3', key: 'support_sos', name: 'SOS', parent_key: 'support', is_system: true });

vi.mock('../../src/pages/feature-flags-page/FeatureFlagsTable', () => ({
  default: (p: {
    refetchRef: { current: (() => void) | null };
    toolbarActions?: React.ReactNode;
    onToggle: (r: typeof rowOn) => void;
    onEdit: (r: typeof rowOn) => void;
    onRemove: (r: typeof rowOn) => void;
  }) => {
    if (m.assignRefetch) p.refetchRef.current = m.refetchSpy;
    return (
      <div>
        {p.toolbarActions}
        <button type="button" onClick={() => p.onToggle(rowOn)}>toggle-on</button>
        <button type="button" onClick={() => p.onToggle(rowOff)}>toggle-off</button>
        <button type="button" onClick={() => p.onEdit(rowOff)}>edit-flag</button>
        <button type="button" onClick={() => p.onRemove(rowOn)}>remove-flag</button>
      </div>
    );
  },
}));
vi.mock('../../src/pages/feature-flags-page/FlagGroupsView', () => ({
  default: (p: { onToggle: (r: typeof rowOn) => void; onEdit: (r: typeof rowOn) => void }) => (
    <div data-testid="groups-view">
      <button type="button" onClick={() => p.onToggle(rowOn)}>groups-toggle</button>
      <button type="button" onClick={() => p.onEdit(systemRow)}>groups-edit-system</button>
    </div>
  ),
}));
vi.mock('../../src/pages/feature-flags-page/FlagEditDialog', () => ({
  default: (p: {
    open: boolean;
    opError: string | null;
    busy: boolean;
    onSave: () => void;
    onClose: () => void;
    setEditing: (fn: (prev: Record<string, unknown>) => Record<string, unknown>) => void;
  }) =>
    p.open ? (
      <div data-testid="flag-dialog">
        {p.opError && <span>err:{p.opError}</span>}
        {p.busy && <span>busy</span>}
        <button
          type="button"
          onClick={() => p.setEditing((prev) => ({ ...prev, key: 'new_one', name: 'New', parent_key: 'support' }))}
        >
          dlg-fill
        </button>
        <button type="button" onClick={p.onSave}>dlg-save</button>
        <button type="button" onClick={p.onClose}>dlg-close</button>
      </div>
    ) : null,
}));

import FeatureFlagsPage from '../../src/pages/feature-flags-page/FeatureFlagsPage';

/** The table tests open the All flags tab; Groups is the default. */
const ALL = { initialEntries: ['/?selectedtab=all'] };

/** A mutation mock that records the variables it was sent. */
const capture = (query: MockedResponse['request']['query'], data: Record<string, unknown>) => {
  const sent: Record<string, unknown>[] = [];
  const mock: MockedResponse = {
    request: {
      query,
      variables: (v: Record<string, unknown>) => {
        sent.push(v);
        return true;
      },
    },
    result: { data },
  };
  return { mock, sent };
};

beforeEach(() => {
  m.notifyError.mockReset();
  m.confirmMock.mockReset();
  m.refetchSpy.mockReset();
  m.assignRefetch = true;
});

describe('FeatureFlagsPage', () => {
  it('toggles a flag on and off with the right toast', async () => {
    renderWithProviders(<FeatureFlagsPage />, { ...ALL, mocks: [setFlagMock()] });
    fireEvent.click(screen.getByRole('button', { name: 'toggle-on' }));
    expect(await screen.findByText('Alpha disabled')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'toggle-off' }));
    expect(await screen.findByText('Beta enabled')).toBeInTheDocument();
  });

  it('shows the mutation error as a toast when toggle fails', async () => {
    renderWithProviders(<FeatureFlagsPage />, { ...ALL, mocks: [setFlagMock({ error: 'toggle boom' })] });
    fireEvent.click(screen.getByRole('button', { name: 'toggle-on' }));
    expect(await screen.findByText('toggle boom')).toBeInTheDocument();
  });

  it('creates a flag from the New Flag dialog', async () => {
    renderWithProviders(<FeatureFlagsPage />, { ...ALL, mocks: [createFlagMock()] });
    fireEvent.click(screen.getByRole('button', { name: 'New Flag' }));
    expect(screen.getByTestId('flag-dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'dlg-save' }));
    expect(await screen.findByText('Saved')).toBeInTheDocument();
    expect(m.refetchSpy).toHaveBeenCalled();
  });

  it('edits an existing flag (null description defaults to empty)', async () => {
    renderWithProviders(<FeatureFlagsPage />, { ...ALL, mocks: [updateFlagMock()] });
    fireEvent.click(screen.getByRole('button', { name: 'edit-flag' }));
    expect(screen.getByTestId('flag-dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'dlg-save' }));
    expect(await screen.findByText('Saved')).toBeInTheDocument();
  });

  it('surfaces a save error inside the dialog', async () => {
    renderWithProviders(<FeatureFlagsPage />, { ...ALL, mocks: [createFlagMock({ error: 'save boom' })] });
    fireEvent.click(screen.getByRole('button', { name: 'New Flag' }));
    fireEvent.click(screen.getByRole('button', { name: 'dlg-save' }));
    expect(await screen.findByText('err:save boom')).toBeInTheDocument();
  });

  it('closes the dialog', () => {
    renderWithProviders(<FeatureFlagsPage />, ALL);
    fireEvent.click(screen.getByRole('button', { name: 'New Flag' }));
    fireEvent.click(screen.getByRole('button', { name: 'dlg-close' }));
    expect(screen.queryByTestId('flag-dialog')).not.toBeInTheDocument();
  });

  it('removes a flag after confirm and refetches', async () => {
    m.confirmMock.mockResolvedValue(true);
    renderWithProviders(<FeatureFlagsPage />, { ...ALL, mocks: [deleteFlagMock()] });
    fireEvent.click(screen.getByRole('button', { name: 'remove-flag' }));
    await waitFor(() => expect(m.refetchSpy).toHaveBeenCalled());
  });

  it('skips removal when confirm is declined', async () => {
    m.confirmMock.mockResolvedValue(false);
    renderWithProviders(<FeatureFlagsPage />, ALL);
    fireEvent.click(screen.getByRole('button', { name: 'remove-flag' }));
    await waitFor(() => expect(m.confirmMock).toHaveBeenCalled());
    expect(m.refetchSpy).not.toHaveBeenCalled();
    expect(m.notifyError).not.toHaveBeenCalled();
  });

  it('reports a delete error via notifyError (null refetchRef)', async () => {
    m.assignRefetch = false;
    m.confirmMock.mockResolvedValue(true);
    renderWithProviders(<FeatureFlagsPage />, { ...ALL, mocks: [deleteFlagMock({ error: 'del boom' })] });
    fireEvent.click(screen.getByRole('button', { name: 'remove-flag' }));
    await waitFor(() => expect(m.notifyError).toHaveBeenCalledWith('del boom'));
  });

  it('opens on the Groups view and switches a flag from it', async () => {
    renderWithProviders(<FeatureFlagsPage />, { mocks: [setFlagMock()] });
    expect(screen.getByTestId('groups-view')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Groups' })).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'groups-toggle' }));
    expect(await screen.findByText('Alpha disabled')).toBeInTheDocument();
  });

  it('moves to the All flags table from its tab', () => {
    renderWithProviders(<FeatureFlagsPage />);
    fireEvent.click(screen.getByRole('tab', { name: 'All flags' }));
    expect(screen.getByRole('button', { name: 'toggle-on' })).toBeInTheDocument();
    expect(screen.queryByTestId('groups-view')).not.toBeInTheDocument();
  });

  it('creates a flag inside the group picked in the dialog', async () => {
    const create = capture(CREATE_FLAG, { createFeatureFlag: { __typename: 'FeatureFlag', id: 'n1' } });
    renderWithProviders(<FeatureFlagsPage />, { mocks: [create.mock] });
    fireEvent.click(screen.getByRole('button', { name: 'New Flag' }));
    fireEvent.click(screen.getByRole('button', { name: 'dlg-fill' }));
    fireEvent.click(screen.getByRole('button', { name: 'dlg-save' }));
    expect(await screen.findByText('Saved')).toBeInTheDocument();
    expect(create.sent[0]).toEqual({
      input: { key: 'new_one', name: 'New', description: '', enabled: false, parent_key: 'support' },
    });
  });

  it("never sends a system flag's group when it is edited", async () => {
    const update = capture(UPDATE_FLAG, { updateFeatureFlag: { __typename: 'FeatureFlag', id: 'f3' } });
    renderWithProviders(<FeatureFlagsPage />, { mocks: [update.mock] });
    fireEvent.click(screen.getByRole('button', { name: 'groups-edit-system' }));
    fireEvent.click(screen.getByRole('button', { name: 'dlg-save' }));
    expect(await screen.findByText('Saved')).toBeInTheDocument();
    expect(update.sent[0]).toEqual({ flag_id: 'f3', input: { name: 'SOS', description: 'a', enabled: false } });
  });

  it('sends a custom flag with no group as null when it is edited', async () => {
    const update = capture(UPDATE_FLAG, { updateFeatureFlag: { __typename: 'FeatureFlag', id: 'f2' } });
    renderWithProviders(<FeatureFlagsPage />, { ...ALL, mocks: [update.mock] });
    fireEvent.click(screen.getByRole('button', { name: 'edit-flag' }));
    fireEvent.click(screen.getByRole('button', { name: 'dlg-save' }));
    expect(await screen.findByText('Saved')).toBeInTheDocument();
    expect(update.sent[0]).toEqual({
      flag_id: 'f2',
      input: { name: 'Beta', description: '', enabled: false, parent_key: null },
    });
  });
});
