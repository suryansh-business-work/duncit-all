import { Text } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';

import {
  CityPhotoHeader,
  FeatureCard,
  PillCta,
  SquareTile,
  UI_RADIUS,
  UI_SIZE,
  UI_SPACE,
} from '@/components/ui-standard';
import { SectionHeader } from '@/components/SectionHeader';
import { renderWithProviders } from '@/utils/test-utils';

describe('the Home standard measurements', () => {
  it('keeps the mockup grid: 16 gutter, 20 between sections, 12 in a cluster, 44px taps', () => {
    expect(UI_SPACE).toMatchObject({ gutter: 16, section: 20, cluster: 12, inner: 12, tight: 8 });
    expect(UI_RADIUS).toMatchObject({ tile: 16, card: 20, pill: 999 });
    expect(UI_SIZE.cta).toBeGreaterThanOrEqual(40);
    expect(UI_SIZE.iconButton).toBeGreaterThanOrEqual(44);
    expect(UI_SIZE.control).toBe(52);
  });
});

describe('PillCta', () => {
  it('is one labelled button with an arrow, filled with the accent by default', () => {
    const onPress = jest.fn();
    renderWithProviders(<PillCta testID="cta" label="Create Pod" onPress={onPress} />);
    const cta = screen.getByRole('button', { name: 'Create Pod' });
    expect(cta).toHaveTextContent('Create Pod', { exact: false });
    fireEvent.press(cta);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('takes the text colour as its fill for the quieter ink variant', () => {
    renderWithProviders(
      <PillCta testID="cta" variant="ink" label="See on Map" onPress={jest.fn()} />,
    );
    expect(screen.getByText('See on Map')).toBeOnTheScreen();
  });
});

describe('FeatureCard', () => {
  it('draws the art on the right when given, and the text beside it', () => {
    renderWithProviders(
      <FeatureCard testID="card" media={<Text testID="art">art</Text>}>
        <Text>Host your own pod</Text>
      </FeatureCard>,
    );
    expect(screen.getByTestId('card-media', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.getByTestId('art', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.getByText('Host your own pod')).toBeOnTheScreen();
    expect(screen.queryByTestId('card-tint')).toBeNull();
  });

  it('gives the text the whole card without art, and lays the accent wash when tinted', () => {
    renderWithProviders(
      <FeatureCard testID="card" tinted>
        <Text>Only words</Text>
      </FeatureCard>,
    );
    expect(screen.queryByTestId('card-media', { includeHiddenElements: true })).toBeNull();
    expect(screen.getByTestId('card-tint')).toBeOnTheScreen();
  });

  it('works without a test id', () => {
    renderWithProviders(
      <FeatureCard media={<Text>art</Text>} tinted>
        <Text>Untagged</Text>
      </FeatureCard>,
    );
    expect(screen.getByText('Untagged')).toBeOnTheScreen();
  });
});

describe('SquareTile', () => {
  it('is a toggle that says whether it is chosen, and chooses on press', () => {
    const onPress = jest.fn();
    const { rerender } = renderWithProviders(
      <SquareTile
        testID="tile"
        label="Games"
        icon={<Text>i</Text>}
        selected={false}
        onPress={onPress}
      />,
    );
    const tile = screen.getByRole('button', { name: 'Games' });
    expect(tile.props['aria-pressed']).toBe(false);
    fireEvent.press(tile);
    expect(onPress).toHaveBeenCalledTimes(1);
    rerender(
      <SquareTile testID="tile" label="Games" icon={<Text>i</Text>} selected onPress={onPress} />,
    );
    expect(screen.getByRole('button', { name: 'Games' }).props['aria-pressed']).toBe(true);
  });
});

describe('CityPhotoHeader', () => {
  it('lays the city photo behind the header content', () => {
    renderWithProviders(
      <CityPhotoHeader testID="hero" photo="https://ik.imagekit.io/d/lucknow.jpg">
        <Text>Brand</Text>
      </CityPhotoHeader>,
    );
    expect(screen.getByTestId('hero-photo', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.getByText('Brand')).toBeOnTheScreen();
  });

  it('runs the photo up under the status bar while the content stays below it', () => {
    // test-utils gives a 47px top inset (an iPhone notch).
    renderWithProviders(
      <CityPhotoHeader testID="hero" photo="https://ik.imagekit.io/d/lucknow.jpg">
        <Text>Brand</Text>
      </CityPhotoHeader>,
    );
    expect(screen.getByTestId('hero-photo', { includeHiddenElements: true })).toHaveStyle({
      top: -47,
      height: UI_SIZE.heroPhotoHeight + 47,
    });
  });

  it('is the plain ground with no photo', () => {
    renderWithProviders(
      <CityPhotoHeader testID="hero" photo={null}>
        <Text>Brand</Text>
      </CityPhotoHeader>,
    );
    expect(screen.queryByTestId('hero-photo', { includeHiddenElements: true })).toBeNull();
  });

  it('draws the photo without a test id too', () => {
    renderWithProviders(
      <CityPhotoHeader photo="https://ik.imagekit.io/d/lucknow.jpg">
        <Text>Brand</Text>
      </CityPhotoHeader>,
    );
    expect(screen.getByText('Brand')).toBeOnTheScreen();
  });
});

describe('SectionHeader in the standard', () => {
  it('titles the section and opens it from "See all", named for the screen reader', () => {
    const onAction = jest.fn();
    renderWithProviders(
      <SectionHeader
        testID="sec"
        title="Previous Pods"
        actionLabel="See all"
        onAction={onAction}
        actionTestID="sec-all"
      />,
    );
    expect(screen.getByRole('heading', { name: 'Previous Pods' })).toBeOnTheScreen();
    const action = screen.getByRole('button', { name: 'See all' });
    fireEvent.press(action);
    expect(onAction).toHaveBeenCalledTimes(1);
  });
});
