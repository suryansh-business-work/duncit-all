import { render, screen } from '@testing-library/react-native';

import { AppHeader as RoutedHeader } from '@/components/AppHeader';

import { AppHeader } from '../AppHeader';

jest.mock('@/components/AppHeader/AppHeader', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    AppHeader: ({ minimal }: { minimal?: boolean }) => (
      <Text testID="member-header">{String(minimal)}</Text>
    ),
  };
});

describe('studio AppHeader', () => {
  it('is what a member screen gets when it imports the member top bar', () => {
    expect(RoutedHeader).toBe(AppHeader);
  });

  it('leaves the member top bar out of a studio app', () => {
    const { toJSON } = render(<AppHeader />);
    expect(toJSON()).toBeNull();
  });

  it('keeps the minimal bar, whose sign-out is the onboarding survey’s only way out', () => {
    render(<AppHeader minimal />);
    expect(screen.getByTestId('member-header')).toHaveTextContent('true');
  });
});
