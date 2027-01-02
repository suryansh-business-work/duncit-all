import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import PodHistoryNextCard from '../PodHistoryNextCard';
import type { PodHistoryItem } from '../queries';

/* The page only ever hands this card a dated pod (see PodHistoryPage.test);
   this pins what it draws when the record is thinner than that. */
describe('PodHistoryNextCard without a pod on the record', () => {
  it('still links to the booking, with the generic title and no date or directions', () => {
    render(
      <MockedProvider mocks={[]}>
        <MemoryRouter>
          <PodHistoryNextCard item={{ id: 'm1', status: 'JOINED', seats: 1, pod: null } as unknown as PodHistoryItem} />
        </MemoryRouter>
      </MockedProvider>,
    );
    expect(screen.getByTestId('pod-history-next')).toHaveTextContent(/^TodayPod/);
    expect(screen.getByTestId('pod-history-view-ticket')).toHaveAttribute('href', '/pod-history/m1');
    expect(screen.queryByTestId('pod-history-directions')).not.toBeInTheDocument();
  });
});
