import { SvgCanvas } from '../podPromo/banner/banner.svg';
import type { ComposeLayer } from './podBanner.compose';
import type { BannerDesign, DesignLayer } from './podBanner.design';

/**
 * A CUSTOM banner's layers, in the order the layout lists them. Runs of text
 * and shapes become one SVG each (text drawn as outlines from the bundled
 * fonts, so it prints the same everywhere); every picture is its own layer
 * between them, so a logo can sit on a card and under a caption.
 *
 * Pictures are fetched beforehand and handed in by key, which keeps this a
 * plain function of the layout: `asset:<id>`, `pod_photo:<index>`,
 * `brand_logo`, `venue_logo`, `host_logo` and `qr:<width>`.
 */
export type PictureBook = ReadonlyMap<string, Buffer>;

type ImageLayer = Extract<DesignLayer, { type: 'image' }>;
type VectorLayer = Exclude<DesignLayer, { type: 'image' }>;

export function imageKey(layer: Pick<ImageLayer, 'source' | 'asset_id' | 'index' | 'w'>): string {
  if (layer.source === 'asset') return `asset:${layer.asset_id ?? ''}`;
  if (layer.source === 'pod_photo') return `pod_photo:${layer.index ?? 0}`;
  if (layer.source === 'qr') return `qr:${Math.round(layer.w)}`;
  return layer.source;
}

export function backgroundKey(background: BannerDesign['background']): string | null {
  if (background.asset_id) return `asset:${background.asset_id}`;
  if (background.pod_photo !== undefined) return `pod_photo:${background.pod_photo}`;
  return null;
}

/** Every picture the layout draws, each once. */
export function neededPictures(design: BannerDesign): string[] {
  const keys = new Set<string>();
  const background = backgroundKey(design.background);
  if (background) keys.add(background);
  for (const layer of design.layers) if (layer.type === 'image') keys.add(imageKey(layer));
  return [...keys];
}

/** Logos and the QR code fit inside their box; photos fill theirs. */
const defaultFit = (source: ImageLayer['source']) => (source === 'asset' || source === 'pod_photo' ? 'cover' : 'contain');

function drawVector(canvas: SvgCanvas, layer: VectorLayer): void {
  if (layer.type === 'text') {
    canvas.text({
      text: layer.text,
      role: layer.font,
      size: layer.size,
      minSize: layer.min_size,
      x: layer.x,
      y: layer.y,
      width: layer.width,
      maxLines: layer.max_lines,
      fill: layer.color,
      align: layer.align,
      leading: layer.leading,
      upper: layer.upper,
    });
  } else if (layer.type === 'rect') {
    canvas.rect(layer.x, layer.y, layer.w, layer.h, layer.color, { opacity: layer.opacity, radius: layer.radius });
  } else if (layer.type === 'pill') {
    canvas.pill(layer.text, { role: layer.font, size: layer.size, x: layer.x, y: layer.y, fill: layer.color, ink: layer.ink, radius: layer.radius ?? layer.size, align: layer.align, maxWidth: layer.max_width });
  } else {
    canvas.wash(layer.y, layer.h, layer.color, layer.from, layer.to);
  }
}

export function designLayers(design: BannerDesign, size: { width: number; height: number }, book: PictureBook): ComposeLayer[] {
  const { width, height } = size;
  const out: ComposeLayer[] = [];
  let vector: SvgCanvas | null = null;
  const flush = () => {
    if (vector) out.push({ svg: vector.toString() });
    vector = null;
  };

  const backgroundPicture = backgroundKey(design.background);
  const picture = backgroundPicture ? book.get(backgroundPicture) : undefined;
  if (picture) out.push({ image: picture, box: { source: 'background', x: 0, y: 0, w: width, h: height, shape: 'rect', fit: 'cover' } });
  const { scrim } = design.background;
  if (scrim) {
    vector = new SvgCanvas(width, height);
    vector.rect(0, 0, width, height, scrim.color, { opacity: scrim.opacity });
  }

  for (const layer of design.layers) {
    if (layer.type === 'image') {
      flush();
      const image = book.get(imageKey(layer));
      const box = { source: layer.source, x: layer.x, y: layer.y, w: layer.w, h: layer.h, shape: layer.shape ?? 'rect', radius: layer.radius, fit: layer.fit ?? defaultFit(layer.source) };
      if (image) out.push({ image, box });
    } else {
      vector ??= new SvgCanvas(width, height);
      drawVector(vector, layer);
    }
  }
  flush();
  return out;
}
