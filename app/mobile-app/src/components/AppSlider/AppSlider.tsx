import { Slider, YStack, type SliderProps } from 'tamagui';

export type AppSliderProps = Omit<SliderProps, 'children'> & {
  /** A media seek bar's loaded part, 0..1, drawn on the rail under the filled part. */
  buffered?: number;
};

/**
 * The app's one single-thumb slider. Tamagui's default track paints
 * `$background`, so on the page only the thumb showed; the rail takes
 * `inputBorder` (3:1 against every ground, WCAG 1.4.11) and the filled part
 * and thumb the brand `primary`.
 */
export function AppSlider({ buffered, ...props }: Readonly<AppSliderProps>) {
  return (
    <Slider {...props}>
      <Slider.Track backgroundColor="$inputBorder">
        {buffered === undefined ? null : (
          <YStack
            testID="app-slider-buffered"
            position="absolute"
            top={0}
            bottom={0}
            left={0}
            width={`${buffered * 100}%`}
            backgroundColor="$color"
            opacity={0.35}
            pointerEvents="none"
          />
        )}
        <Slider.TrackActive backgroundColor="$primary" />
      </Slider.Track>
      <Slider.Thumb index={0} circular size="$2" backgroundColor="$primary" borderWidth={0} />
    </Slider>
  );
}
