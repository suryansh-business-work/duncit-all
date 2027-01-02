import { StyleSheet } from 'react-native';
import { screen } from '@testing-library/react-native';

import { AccountInfoRow } from '@/components/account/AccountInfoRow';
import { StackScreen } from '@/components/StackScreen';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ goBack: jest.fn(), canGoBack: () => true, navigate: jest.fn() }),
}));

describe('StackScreen, centred', () => {
  it('puts the title in the middle', () => {
    renderWithProviders(
      <StackScreen title="Settings" testID="s" centred>
        {null}
      </StackScreen>,
    );
    expect(StyleSheet.flatten(screen.getByTestId('s-title').props.style)).toMatchObject({
      textAlign: 'center',
    });
  });
});

describe('AccountInfoRow', () => {
  const chevrons = () => screen.UNSAFE_queryAllByProps({ name: 'chevron-right' });

  it('ends a verified detail on its tick, not a chevron', () => {
    renderWithProviders(
      <AccountInfoRow icon="email" label="Email" value="a@b.co" verified onPress={jest.fn()} />,
    );
    expect(chevrons()).toHaveLength(0);
    expect(screen.UNSAFE_queryAllByProps({ name: 'verified' }).length).toBeGreaterThan(0);
  });

  it('ends any other detail on a chevron', () => {
    renderWithProviders(
      <AccountInfoRow icon="phone" label="Phone" value="1" onPress={jest.fn()} />,
    );
    expect(chevrons().length).toBeGreaterThan(0);
  });
});
