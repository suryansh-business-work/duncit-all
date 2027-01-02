/** The board's category tiles: one is picked at a time, "All categories" is ''. */
import type { GigCategory } from '@duncit/utils';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import GigCategoryStrip from '../src/board/GigCategoryStrip';

const categories: GigCategory[] = [
  { id: 'c1', title: 'Photography & Videography', examples: [] },
  { id: 'c2', title: 'Food, Catering', examples: [] },
];

describe('the category strip', () => {
  it('draws a short caption per tile but announces the whole title', () => {
    render(<GigCategoryStrip categories={categories} value="" onChange={vi.fn()} />);
    expect(screen.getByRole('group', { name: 'Category' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Photography & Videography' })).toHaveTextContent(/^Photography$/);
    expect(screen.getByRole('button', { name: 'Food, Catering' })).toHaveTextContent(/^Food$/);
    expect(screen.getByRole('button', { name: 'All categories' })).toHaveTextContent('All categories');
  });

  it('marks the picked tile and reports a new pick', () => {
    const onChange = vi.fn();
    render(<GigCategoryStrip categories={categories} value="c1" onChange={onChange} />);
    const photo = screen.getByRole('button', { name: 'Photography & Videography' });
    const all = screen.getByRole('button', { name: 'All categories' });
    expect(photo).toHaveAttribute('aria-pressed', 'true');
    expect(all).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(all);
    fireEvent.click(screen.getByRole('button', { name: 'Food, Catering' }));
    expect(onChange.mock.calls).toEqual([[''], ['c2']]);
  });
});
