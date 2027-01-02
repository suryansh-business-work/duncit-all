import { screen } from '@testing-library/react-native';
import { MaterialIcons } from '@expo/vector-icons';

import { AppImage } from '@/components/AppImage';
import { renderWithProviders } from '@/utils/test-utils';
import { BadgeArt } from '../BadgeArt';

describe('BadgeArt', () => {
  it('shows the server picture whole, not cropped to a circle', () => {
    renderWithProviders(
      <BadgeArt uri="https://img/host.png" width={56} height={58} iconColor="#000" />,
    );
    const image = screen.UNSAFE_getByType(AppImage);
    expect(image.props.source).toEqual({ uri: 'https://img/host.png' });
    expect(image.props.resizeMode).toBe('contain');
    expect(image.props.style).toEqual({ width: 56, height: 58 });
    expect(screen.UNSAFE_queryByType(MaterialIcons)).toBeNull();
  });

  it.each([undefined, null, ''])('shows the trophy for a badge with no picture (%j)', (uri) => {
    renderWithProviders(<BadgeArt uri={uri} width={64} iconColor="#000" />);
    expect(screen.UNSAFE_queryByType(AppImage)).toBeNull();
    const trophy = screen.UNSAFE_getByType(MaterialIcons);
    expect(trophy.props).toMatchObject({ name: 'emoji-events', size: 29, color: '#000' });
  });
});
