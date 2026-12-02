import { Box } from '@mui/material';

interface Props {
  /** A one-colour (white on transparent) icon image. */
  url: string;
  size: number;
  testId?: string;
}

/**
 * A line icon painted in the CURRENT text colour: the image is a mask over
 * `currentColor`, so it follows the colour theme and the chip it sits in
 * (white on a selected fill, ink elsewhere) with the same contrast as the
 * label beside it. Decorative — the label names the category. Native twin:
 * an Image with tintColor.
 */
export default function LineIcon({ url, size, testId }: Readonly<Props>) {
  const image = `url(${JSON.stringify(url)})`;
  const mask = { maskImage: image, maskPosition: 'center', maskSize: 'contain', maskRepeat: 'no-repeat' };
  const webkitMask = { WebkitMaskImage: image, WebkitMaskPosition: 'center', WebkitMaskSize: 'contain', WebkitMaskRepeat: 'no-repeat' };
  return (
    <Box
      component="span"
      aria-hidden
      data-testid={testId}
      sx={{ display: 'inline-block', width: size, height: size, flex: '0 0 auto', bgcolor: 'currentColor', ...mask, ...webkitMask }}
    />
  );
}
