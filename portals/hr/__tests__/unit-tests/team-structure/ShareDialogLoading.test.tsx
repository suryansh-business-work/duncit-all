import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import ShareDialog from '../../../src/pages/team-structure/ShareDialog';

vi.mock('@duncit/app-settings', async (io) => (await import('./support')).withKeys(await io<typeof import('@duncit/app-settings')>()));
// The share list has not arrived yet: the query has no data.
vi.mock('@apollo/client/react', () => ({
  useQuery: () => ({ data: undefined, refetch: vi.fn() }),
  useMutation: () => [vi.fn(), { loading: false }],
}));
vi.mock('@mui/x-date-pickers/DatePicker', () => ({ DatePicker: ({ label }: { label: string }) => <input aria-label={label} /> }));

describe('ShareDialog before the links have loaded', () => {
  it('shows no links and says there are none yet, while still offering to create one', () => {
    render(<ShareDialog structureId="s1" open onClose={vi.fn()} />);
    expect(screen.getByText('hr.teamStructure.share.none')).toBeInTheDocument();
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'hr.teamStructure.share.create' })).toBeEnabled();
  });
});
