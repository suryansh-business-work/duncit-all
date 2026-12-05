import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import FeatureFlagsTable from '../../src/pages/feature-flags-page/FeatureFlagsTable';
import type { FeatureFlagRow } from '../../src/pages/feature-flags-page/queries';
import { makeFeatureFlagRow } from '../mocks/feature-flag.mock';

const fetchFor = (rows: FeatureFlagRow[]) => vi.fn(async () => ({ rows, total: rows.length }));

const handlers = () => ({ onToggle: vi.fn(), onEdit: vi.fn(), onRemove: vi.fn() });

beforeEach(() => {
  window.localStorage.clear();
});

describe('FeatureFlagsTable', () => {
  it('shows the empty state when there are no flags', async () => {
    render(<FeatureFlagsTable fetchRows={fetchFor([])} refetchRef={{ current: null }} {...handlers()} />);
    expect(await screen.findByText(/No feature flags yet/i)).toBeInTheDocument();
  });

  it('renders system/custom rows, the em-dash for missing descriptions, and wires actions', async () => {
    const onToggle = vi.fn(),
      onEdit = vi.fn(),
      onRemove = vi.fn();
    const flags = [
      makeFeatureFlagRow({ id: '1', key: 'sys_flag', name: 'System Flag', description: 'has desc', enabled: true, is_system: true, effective_enabled: true }),
      makeFeatureFlagRow({ id: '2', key: 'cust_flag', name: 'Custom Flag', description: '', enabled: false, is_system: false, parent_key: 'support' }),
      makeFeatureFlagRow({ id: '3', key: 'held_flag', name: 'Held Flag', description: 'held', enabled: true, parent_key: 'support', effective_enabled: false }),
    ];
    render(
      <FeatureFlagsTable
        fetchRows={fetchFor(flags)}
        refetchRef={{ current: null }}
        toolbarActions={<button type="button">New Flag</button>}
        onToggle={onToggle}
        onEdit={onEdit}
        onRemove={onRemove}
      />,
    );

    expect(await screen.findByText('sys_flag')).toBeInTheDocument();
    expect(screen.getByText('System')).toBeInTheDocument();
    expect(screen.getAllByText('Custom')).toHaveLength(2);
    expect(screen.getByText('has desc')).toBeInTheDocument();
    // Empty description, plus the Group cell of each row that sits in no group.
    expect(screen.getAllByText('—')).toHaveLength(2);
    expect(screen.getAllByText('support')).toHaveLength(2); // the two rows inside Support
    // On now: the system row is on; the held row is switched on but its group holds it off.
    expect(screen.getAllByText('Yes')).toHaveLength(1);
    expect(screen.getAllByText('No')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'New Flag' })).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('switch')[0]); // toggle first row
    fireEvent.click(screen.getAllByTestId('EditIcon')[0].closest('button')!);
    // Delete is disabled for the system row, enabled for the custom row. Sorting
    // is server-side, so the grid keeps the fetch order: sys_flag, then cust_flag.
    const deleteButtons = screen.getAllByTestId('DeleteIcon').map((i) => i.closest('button')!);
    expect(deleteButtons).toHaveLength(3);
    expect(deleteButtons[0]).toBeDisabled();
    expect(deleteButtons[1]).toBeEnabled();
    fireEvent.click(deleteButtons[1]);

    expect(onToggle).toHaveBeenCalledWith(flags[0]);
    expect(onEdit).toHaveBeenCalledWith(flags[0]);
    expect(onRemove).toHaveBeenCalledTimes(1);
    expect(onRemove).toHaveBeenCalledWith(flags[1]);
  });
});
