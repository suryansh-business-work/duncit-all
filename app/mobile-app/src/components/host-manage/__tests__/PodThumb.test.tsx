import { act, screen } from '@testing-library/react-native';
import { Image } from 'expo-image';

import { PodThumb } from '@/components/host-manage/PodThumb';
import { renderWithProviders } from '@/utils/test-utils';

describe('PodThumb', () => {
  it('shows the whole cover in a 16:9 box, and the event glyph once it fails to load', () => {
    renderWithProviders(<PodThumb uri="https://cdn/cover.jpg" />);
    const image = screen.UNSAFE_getByType(Image);
    expect(image.props.source).toEqual({ uri: 'https://cdn/cover.jpg' });
    expect(image.props.contentFit).toBe('contain');
    expect(image.props.style).toMatchObject({ width: 80, height: 45 });
    act(() => image.props.onError());
    expect(screen.getByTestId('pod-thumb-fallback')).toBeOnTheScreen();
  });

  it('shows the event glyph for a pod with no still', () => {
    renderWithProviders(<PodThumb />);
    expect(screen.getByTestId('pod-thumb-fallback')).toBeOnTheScreen();
    expect(screen.UNSAFE_queryAllByType(Image)).toHaveLength(0);
  });
});
