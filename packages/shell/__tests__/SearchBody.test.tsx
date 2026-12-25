/** The line under the header search's results while the console's own section is still out. */
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SearchBody } from '../src/chrome/global-search/SearchBody';
import type { ResultSection } from '../src/chrome/global-search/sections';

const records = { result: null, pending: false, error: null, retry: vi.fn(), tooShort: false };
const ai = { asked: '', result: null, pending: false, error: null, retry: vi.fn() };

const mount = (sections: ResultSection[], pending: boolean) =>
  render(
    <SearchBody
      mode="search"
      text="zz"
      sections={sections}
      listId="list"
      activeIndex={0}
      onOpen={vi.fn()}
      onHover={vi.fn()}
      records={records}
      ai={ai}
      extra={{ pending, error: null, retry: vi.fn() }}
    />,
  );

const reports: ResultSection[] = [
  { id: 'pages-here', heading: 'Pages', options: [{ kind: 'page', id: 'p1', label: 'Zz reports', path: '/r', portal: null }] },
];

describe('SearchBody while the console’s own search is out', () => {
  it('says it is still searching when there is nothing to list yet', () => {
    mount([], true);

    expect(screen.getByText(/Searching every console/)).toBeInTheDocument();
    expect(screen.queryByText(/Nothing found/)).toBeNull();
  });

  it('lists what it has without a working line', () => {
    mount(reports, true);

    expect(screen.getByRole('option', { name: /Zz reports/ })).toBeInTheDocument();
    expect(screen.queryByText(/Searching every console/)).toBeNull();
  });

  it('says nothing was found once it has answered with nothing', () => {
    mount([], false);

    expect(screen.getByText(/Nothing found/)).toBeInTheDocument();
  });
});
