import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import SearchFilterSheet from '../SearchFilterSheet';

const TREE = [
  { id: 's1', name: 'For You', slug: 'you', level: 'SUPER', parent_id: null },
  { id: 'c1', name: 'Sports', slug: 'sports', level: 'CATEGORY', parent_id: 's1' },
  { id: 'u1', name: 'Badminton', slug: 'badminton', level: 'SUB', parent_id: 'c1' },
];

function sheet(categoryId = '', categories = TREE) {
  const spies = { onClose: vi.fn(), onSelect: vi.fn() };
  render(<SearchFilterSheet open categories={categories} categoryId={categoryId} {...spies} />);
  return spies;
}

const openRow = (level: string) => fireEvent.click(screen.getByTestId(`search-filter-sheet-row-${level}`));

describe('SearchFilterSheet', () => {
  it('lists the three levels closed, and locks a level until the one above is chosen', () => {
    const { onSelect } = sheet();
    expect(screen.queryByTestId('search-filter-sheet-chip-all')).toBeNull();

    openRow('category');
    expect(screen.getByTestId('search-filter-sheet-hint').textContent).toBe('Select a super category first');
    openRow('sub');
    expect(screen.getByTestId('search-filter-sheet-hint').textContent).toBe('Select a category first');

    openRow('super');
    fireEvent.click(screen.getByTestId('search-filter-sheet-chip-s1'));
    expect(onSelect).toHaveBeenLastCalledWith('s1');
    openRow('super');
    expect(screen.queryByTestId('search-filter-sheet-chip-s1')).toBeNull();
  });

  it('names what is chosen at each level, and "All" falls back to the level above', () => {
    const { onSelect } = sheet('u1');
    expect(screen.getByTestId('search-filter-sheet-row-super').textContent).toContain('For You');
    expect(screen.getByTestId('search-filter-sheet-row-category').textContent).toContain('Sports');
    expect(screen.getByTestId('search-filter-sheet-row-sub').textContent).toContain('Badminton');

    openRow('sub');
    expect(screen.getByTestId('search-filter-sheet-chip-u1').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByTestId('search-filter-sheet-chip-all'));
    expect(onSelect).toHaveBeenLastCalledWith('c1');
  });

  it('resets the selection and applies by closing', () => {
    const { onSelect, onClose } = sheet('c1');
    fireEvent.click(screen.getByTestId('search-filter-sheet-reset'));
    expect(onSelect).toHaveBeenCalledWith('');
    fireEvent.click(screen.getByTestId('search-filter-sheet-apply'));
    expect(onClose).toHaveBeenCalled();
  });

  it('says so when no category has been published', () => {
    sheet('', []);
    expect(screen.getByTestId('search-filter-sheet-empty')).toBeTruthy();
  });
});
