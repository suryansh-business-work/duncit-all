import { useEffect, useState, type RefObject } from 'react';
import { Box } from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import type { ClickstreamHeatmapBackground } from '@duncit/gql-types';
import { canvasHeight, drawHeatmap, type GridCell, type GridShape } from './heatmap-draw';

/** The width a heatmap is drawn at; the page scales it down on a narrow screen. */
const WIDTH = 360;

interface Props {
  grid: GridShape;
  cells: readonly GridCell[];
  intensity: number;
  background?: Pick<ClickstreamHeatmapBackground, 'url' | 'width' | 'height'> | null;
  /** A difference: positive cells in one colour, negative in another. */
  diff?: boolean;
  ariaLabel: string;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  testId: string;
}

/** Loads the reference screenshot once per link, cross-origin so the canvas can still be saved as PNG. */
function useBackground(url: string | undefined): HTMLImageElement | null {
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    setImage(null);
    if (!url) return undefined;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => setImage(img);
    img.src = url;
    return () => {
      img.onload = null;
    };
  }, [url]);
  return image;
}

/** A heatmap grid drawn on a canvas over the screen's reference picture when there is one. */
export default function HeatmapCanvas({ grid, cells, intensity, background, diff, ariaLabel, canvasRef, testId }: Readonly<Props>) {
  const theme = useTheme();
  const image = useBackground(background?.url);
  const height = canvasHeight(WIDTH, grid, background);
  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const hot = theme.palette.error.main;
    const cool = theme.palette.info.main;
    drawHeatmap(ctx, grid, cells, {
      width: WIDTH,
      height,
      intensity,
      background: image,
      backgroundSize: background,
      colorOf: (strength, negative) => alpha(diff && negative ? cool : hot, 0.15 + strength * 0.75),
    });
  }, [canvasRef, grid, cells, intensity, image, background, diff, height, theme]);
  return (
    <Box role="img" aria-label={ariaLabel} sx={{ maxWidth: '100%', overflowX: 'auto', border: 1, borderColor: 'divider', borderRadius: 1, bgcolor: 'background.default', width: 'fit-content' }}>
      <canvas ref={canvasRef} width={WIDTH} height={height} data-testid={testId} style={{ display: 'block', maxWidth: '100%' }} />
    </Box>
  );
}
