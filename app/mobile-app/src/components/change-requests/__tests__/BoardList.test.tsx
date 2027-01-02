import { screen } from '@testing-library/react-native';
import type { PodChangeRow } from '@duncit/utils';

import { fallbackT } from '@/i18n/fallback';
import { renderWithProviders } from '@/utils/test-utils';
import { BoardList } from '../BoardList';

const mount = (subtitle?: string) =>
  renderWithProviders(
    <BoardList
      testID="list"
      title="Waiting on you"
      subtitle={subtitle}
      emptyText="Nothing is waiting"
      rows={[]}
      busy={false}
      when={(iso) => iso}
      filedOn={(iso) => iso}
    />,
  );

describe('BoardList', () => {
  it('heads the list with its label and the line under it', () => {
    mount('A pod that needs you.');
    expect(screen.getByRole('heading', { name: 'Waiting on you' })).toBeOnTheScreen();
    expect(screen.getByTestId('list-subtitle')).toHaveTextContent('A pod that needs you.');
    expect(screen.getByText('Nothing is waiting')).toBeOnTheScreen();
  });

  it('draws no line under a label that has none', () => {
    mount();
    expect(screen.queryByTestId('list-subtitle')).toBeNull();
  });
});

const offered = (slot: string | null) =>
  ({
    id: 'r1',
    change_request_no: 'CR-9',
    role: 'VENUE',
    status: 'OPEN',
    resolution: 'NONE',
    reason: '',
    health_penalty: 0,
    created_at: '1 Jan',
    pod: { pod_title: 'Night Smash', attendee_count: 2, pod_date_time: '3 Jan' },
    offer: { venue_id: 'v1', slot_start_at: slot },
  }) as PodChangeRow;

describe('BoardList rows', () => {
  const list = (slot: string | null) =>
    renderWithProviders(
      <BoardList
        testID="list"
        title="Waiting on you"
        emptyText="Nothing is waiting"
        rows={[offered(slot)]}
        busy={false}
        when={(iso) => iso}
        filedOn={(iso) => `on ${iso}`}
      />,
    );

  it('shows the slot the venue was offered, as the web card does', () => {
    list('4 Jan');
    expect(screen.getByText(fallbackT('changeRequest.slot'))).toBeOnTheScreen();
    expect(screen.getByText('on 4 Jan')).toBeOnTheScreen();
  });

  it('shows no slot line without one', () => {
    list(null);
    expect(screen.queryByText(fallbackT('changeRequest.slot'))).toBeNull();
  });
});
