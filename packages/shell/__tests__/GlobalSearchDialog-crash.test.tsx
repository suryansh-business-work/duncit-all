import { describe, expect, it, vi } from 'vitest';
import { MockedProvider } from '@apollo/client/testing/react';
import { render, screen } from '@testing-library/react';

vi.mock('react-router', () => ({ useNavigate: () => vi.fn() }));
vi.mock('../src/chrome/global-search/useRecordSearch', () => ({
  useRecordSearch: () => {
    throw new Error('search exploded');
  },
}));

import { GlobalSearchDialog } from '../src/chrome/global-search/GlobalSearchDialog';

describe('GlobalSearchDialog crash', () => {
  it('shows Retry and Report an Issue inside the dialog instead of taking the page down', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(
      <MockedProvider mocks={[]}>
        <div>
          <p>page behind</p>
          <GlobalSearchDialog open onClose={vi.fn()} items={[]} currentPortal="crm" />
        </div>
      </MockedProvider>
    );
    expect(screen.getByText('page behind')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /report/i })).toBeInTheDocument();
    spy.mockRestore();
  });
});
