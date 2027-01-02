import { screen } from '@testing-library/react-native';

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
