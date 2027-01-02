import { ThemeProvider, createTheme } from '@mui/material/styles';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import FilterSortPills from '../FilterSortPills';

type Props = Parameters<typeof FilterSortPills>[0];

const renderPills = (over: Partial<Props> = {}) => {
  const spies = { onFilter: vi.fn(), onSort: vi.fn() };
  render(
    <ThemeProvider theme={createTheme()}>
      <FilterSortPills filterTestId="f" sortTestId="s" {...spies} {...over} />
    </ThemeProvider>
  );
  return spies;
};

describe('FilterSortPills', () => {
  it('names both pills, Filter before Sort, and reports each press', () => {
    const spies = renderPills();
    const names = screen.getAllByRole('button').map((button) => button.textContent);
    expect(names).toEqual(['Filter', 'Sort']);

    fireEvent.click(screen.getByTestId('f'));
    expect(spies.onFilter).toHaveBeenCalledTimes(1);
    expect(spies.onSort).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('s'));
    expect(spies.onSort).toHaveBeenCalledTimes(1);
  });

  it('fills the Filter pill only while a filter is applied', () => {
    renderPills({ filterActive: true });
    expect(screen.getByTestId('f').className).toContain('MuiButton-contained');
    expect(screen.getByTestId('s').className).not.toContain('MuiButton-contained');
  });

  it('shows the applied count, the longer accessible names and what follows the pills', () => {
    renderPills({
      filterCount: 2,
      filterLabel: 'Filter by category',
      sortLabel: 'Sort saved pods',
      filterExpanded: true,
      sortExpanded: false,
      trailing: <span>why this order</span>,
    });
    expect(screen.getByText('2')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Filter by category' }).getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('button', { name: 'Sort saved pods' }).getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByText('why this order')).toBeTruthy();
  });
});
