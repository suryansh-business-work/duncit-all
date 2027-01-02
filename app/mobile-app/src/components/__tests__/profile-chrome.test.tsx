import { Linking } from 'react-native';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { AddPostFab } from '@/components/profile/AddPostFab';
import { ProfileShortcuts } from '@/components/profile/ProfileShortcuts';
import { ProfileTopBar } from '@/components/profile/ProfileTopBar';
import { FAB_SPACE } from '@/components/profile/useFabClearance';
import { renderWithProviders } from '@/utils/test-utils';

const mockCopy = jest.fn().mockResolvedValue(true);
jest.mock('expo-clipboard', () => ({ setStringAsync: (v: string) => mockCopy(v) }));

const me = {
  user_id: 'u',
  first_name: 'Sam',
  last_name: 'Lee',
  full_name: 'Sam Lee',
  email: 's@x.com',
  is_email_verified: true,
  profile_photo: null,
  bio: 'hi there',
  roles: ['HOST'],
  profile_links: [{ label: 'Site', url: 'https://x.com' }],
  followers_count: 3,
  following_count: 5,
  pet_profile: {
    name: 'Rex',
    species: 'Dog',
    breed: 'Lab',
    age: 2,
    photo_url: null,
    bio: 'good boy',
  },
};

describe('ProfileTopBar', () => {
  it('titles the page with the handle, copies its link, and goes back or to settings', async () => {
    const onBack = jest.fn();
    const onSettings = jest.fn();
    renderWithProviders(
      <ProfileTopBar username="sam.lee" onBack={onBack} onSettings={onSettings} />,
    );
    expect(screen.getByText('@sam.lee')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('profile-handle'));
    await waitFor(() => expect(screen.getByTestId('profile-handle-copied')).toBeOnTheScreen());
    expect(mockCopy).toHaveBeenCalledWith(expect.stringContaining('/u/sam.lee'));
    fireEvent.press(screen.getByTestId('profile-back'));
    fireEvent.press(screen.getByTestId('profile-settings'));
    expect(onBack).toHaveBeenCalled();
    expect(onSettings).toHaveBeenCalled();
  });

  it('says Profile when there is no handle yet', () => {
    renderWithProviders(
      <ProfileTopBar username={null} onBack={jest.fn()} onSettings={jest.fn()} />,
    );
    expect(screen.getByText('Profile')).toBeOnTheScreen();
  });
});

const shortcuts = (over: object = {}, onHost = jest.fn(), onVenue = jest.fn()) =>
  renderWithProviders(
    <ProfileShortcuts me={{ ...me, ...over } as never} onOpenHost={onHost} onOpenVenue={onVenue} />,
  );

describe('ProfileShortcuts', () => {
  it('opens hosting and venue', () => {
    const onHost = jest.fn();
    const onVenue = jest.fn();
    shortcuts({}, onHost, onVenue);
    fireEvent.press(screen.getByTestId('profile-host'));
    fireEvent.press(screen.getByTestId('profile-venue'));
    expect(onHost).toHaveBeenCalled();
    expect(onVenue).toHaveBeenCalled();
  });

  it('opens the links in a sheet, follows one, and closes', () => {
    const openSpy = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);
    shortcuts();
    expect(screen.queryByTestId('profile-links-sheet')).toBeNull();
    fireEvent.press(screen.getByTestId('profile-links'));
    fireEvent.press(screen.getByLabelText('Site'));
    expect(openSpy).toHaveBeenCalledWith('https://x.com');
    fireEvent.press(screen.getByTestId('profile-links-sheet-close'));
    expect(screen.queryByTestId('profile-links-sheet')).toBeNull();
    openSpy.mockRestore();
  });

  it('labels the pet shortcut with its name and shows the pet in a sheet', () => {
    shortcuts();
    expect(screen.getByTestId('profile-pet')).toHaveTextContent(/Rex/);
    fireEvent.press(screen.getByTestId('profile-pet'));
    expect(screen.getByText('Dog · Lab · 2 yrs')).toBeOnTheScreen();
    expect(screen.getByText('good boy')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('profile-pet-sheet-close'));
    expect(screen.queryByTestId('profile-pet-sheet')).toBeNull();
  });

  it('copes with a pet that has no name, breed, age or bio', () => {
    shortcuts({ pet_profile: { name: '', species: 'Dog', breed: null, age: null, bio: null } });
    expect(screen.getByTestId('profile-pet')).toHaveTextContent(/Pet/);
    fireEvent.press(screen.getByTestId('profile-pet'));
    expect(screen.getByText('Dog')).toBeOnTheScreen();
    expect(screen.queryByText('good boy')).toBeNull();
  });

  it('shows only hosting and venue without links or a pet', () => {
    shortcuts({ profile_links: [], pet_profile: null });
    expect(screen.queryByTestId('profile-links')).toBeNull();
    expect(screen.queryByTestId('profile-pet')).toBeNull();
    expect(screen.getByTestId('profile-host')).toBeOnTheScreen();
  });
});

describe('AddPostFab', () => {
  it('adds a post, and waits while one is uploading', () => {
    const onPress = jest.fn();
    const { rerender } = renderWithProviders(<AddPostFab uploading={false} onPress={onPress} />);
    fireEvent.press(screen.getByTestId('profile-add-post'));
    expect(onPress).toHaveBeenCalledTimes(1);
    rerender(<AddPostFab uploading onPress={onPress} />);
    fireEvent.press(screen.getByTestId('profile-add-post'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('is not drawn once it has moved wholly out of its band', () => {
    const { rerender } = renderWithProviders(
      <AddPostFab uploading={false} onPress={jest.fn()} shift={FAB_SPACE - 1} />,
    );
    expect(screen.getByTestId('profile-add-post')).toHaveStyle({ display: 'flex' });
    rerender(<AddPostFab uploading={false} onPress={jest.fn()} shift={FAB_SPACE} />);
    expect(screen.getByTestId('profile-add-post', { includeHiddenElements: true })).toHaveStyle({
      display: 'none',
    });
  });
});
