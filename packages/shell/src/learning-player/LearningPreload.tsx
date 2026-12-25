interface Props {
  url?: string;
  /** The other language of the playing video: buffered ahead, so a switch is near instant. */
  eager?: boolean;
}

/**
 * Fetches ahead of need in a hidden video. For the next video only the first
 * bytes (its length and first picture), so it opens at once when the viewer goes
 * on; for the other language the browser is asked to buffer it.
 */
export default function LearningPreload({ url, eager = false }: Readonly<Props>) {
  if (!url) return null;
  return <video src={url} preload={eager ? 'auto' : 'metadata'} muted playsInline hidden aria-hidden tabIndex={-1} data-testid={eager ? 'learning-preload-language' : 'learning-preload'} />;
}
