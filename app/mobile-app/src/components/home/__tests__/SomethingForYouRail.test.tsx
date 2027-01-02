import { StyleSheet } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';

import { SomethingForYouAction } from '@/generated/graphql/graphql';
import type { SomethingForYouCard } from '@/hooks/useSomethingForYou';
import { renderWithProviders } from '@/utils/test-utils';

import { SomethingForYouRail } from '../SomethingForYouRail';

let mockItems: SomethingForYouCard[] = [];
jest.mock('@/hooks/useSomethingForYou', () => ({ useSomethingForYou: () => mockItems }));

const card = (over: Partial<SomethingForYouCard> = {}) =>
  ({
    id: 'c1',
    title: 'Invite friends',
    image_url: 'https://cdn.duncit.test/invite.jpg',
    bottom_text: 'Refer and earn',
    action_type: SomethingForYouAction.Route,
    link_path: '/referral',
    link_url: '',
    ...over,
  }) as SomethingForYouCard;

const onOpen = jest.fn();
const show = (...items: SomethingForYouCard[]) => {
  mockItems = items;
  renderWithProviders(<SomethingForYouRail onOpen={onOpen} />);
};

beforeEach(() => onOpen.mockClear());

it('shows nothing while the admin has no cards', () => {
  show();
  expect(screen.queryByTestId('something-for-you-rail')).toBeNull();
});

it('names a card by its title and its line, and opens where the admin pointed it', () => {
  show(card());
  const tile = screen.getByRole('button', { name: 'Invite friends, Refer and earn' });
  fireEvent.press(tile);
  expect(onOpen).toHaveBeenCalledWith({ kind: 'route', path: '/referral' });
  expect(StyleSheet.flatten(tile.props.style)).toMatchObject({ width: 152, height: 200 });
});

it('is a picture, not a button, when the card leads nowhere, with no empty line under its title', () => {
  show(card({ action_type: SomethingForYouAction.None, bottom_text: '' }));
  const tile = screen.getByTestId('something-for-you-tile-c1');
  expect(tile).toHaveProp('accessibilityRole', 'image');
  expect(screen.getByLabelText('Invite friends')).toBe(tile);
  fireEvent.press(tile);
  expect(onOpen).not.toHaveBeenCalled();
  expect(screen.queryByText('Refer and earn')).toBeNull();
});
