import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { renderWithProviders } from '../testkit';
import { makeFeatureFlag } from '../mocks/feature-flag.mock';
import { QUERY, blankFlag, type FlagEdit } from '../../src/pages/feature-flags-page/queries';
import FlagEditDialog from '../../src/pages/feature-flags-page/FlagEditDialog';

const flags = [
  makeFeatureFlag({ id: 'g', key: 'support', name: 'Support' }),
  makeFeatureFlag({ id: 'c', key: 'support_sos', name: 'SOS Alert', parent_key: 'support' }),
  makeFeatureFlag({ id: 'a', key: 'ai', name: 'AI' }),
];
const flagsMock = (): MockedResponse => ({ request: { query: QUERY }, result: { data: { featureFlags: flags } } });

const renderDialog = (editing: FlagEdit) => {
  const setEditing = vi.fn();
  renderWithProviders(
    <FlagEditDialog
      open
      editing={editing}
      setEditing={setEditing}
      busy={false}
      opError={null}
      onClose={vi.fn()}
      onSave={vi.fn()}
    />,
    { mocks: [flagsMock()] },
  );
  return setEditing;
};

const groupField = () => screen.getByTestId('flag-edit-group');

describe('FlagEditDialog group', () => {
  it('lets a new flag go into a group, offering every top-level flag', async () => {
    const setEditing = renderDialog({ ...blankFlag, key: 'support_chat' });
    expect(screen.getByText('A flag inside a group is on only while the group is on too.')).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Group' }));
    const list = await screen.findByRole('listbox');
    expect(within(list).getAllByRole('option').map((o) => o.textContent)).toEqual([
      'No group',
      'AI (ai)',
      'Support (support)',
    ]);
    fireEvent.click(within(list).getByRole('option', { name: 'Support (support)' }));
    const update = setEditing.mock.calls[0][0] as (prev: FlagEdit) => FlagEdit;
    expect(update({ ...blankFlag }).parent_key).toBe('support');
  });

  it("locks a system flag's group, saying the platform sets it", () => {
    renderDialog({ ...blankFlag, id: 'c', key: 'support_sos', name: 'SOS Alert', parent_key: 'support', is_system: true });
    expect(groupField()).toBeDisabled();
    expect(screen.getByText("A system flag's group is set by the platform.")).toBeInTheDocument();
  });

  it('locks the group of a flag that is itself a group', async () => {
    renderDialog({ ...blankFlag, id: 'g', key: 'support', name: 'Support' });
    expect(
      await screen.findByText('This flag is a group, so it cannot go inside another group.'),
    ).toBeInTheDocument();
    expect(groupField()).toBeDisabled();
  });
});
