import { screen } from '@testing-library/react-native';
import { Text } from 'tamagui';

import { LaunchSection } from '@/components/city-launch/LaunchSection';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/components/city-launch/LaunchBackdrop', () => ({
  LaunchBackdrop: (props: object) =>
    jest.requireActual('react').createElement(jest.requireActual('react-native').View, props),
}));

describe('LaunchSection', () => {
  it('lays its copy over the backdrop it was given', () => {
    renderWithProviders(
      <LaunchSection
        testID="hero"
        media={{ videoUrl: 'https://v/clip.mp4', imageUrl: 'https://i/still.jpg' }}
        minHeight={600}
      >
        <Text>Join the waitlist</Text>
      </LaunchSection>,
    );
    const backdrop = screen.getByTestId('hero-backdrop');
    expect(backdrop.props.videoUrl).toBe('https://v/clip.mp4');
    expect(backdrop.props.imageUrl).toBe('https://i/still.jpg');
    expect(screen.getByText('Join the waitlist')).toBeOnTheScreen();
  });
});
