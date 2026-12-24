/** Fetches only the first bytes of the next video (its length and first picture), so it opens at once when the viewer goes on. */
export default function LearningPreload({ url }: Readonly<{ url?: string }>) {
  if (!url) return null;
  return <video src={url} preload="metadata" muted playsInline hidden aria-hidden tabIndex={-1} data-testid="learning-preload" />;
}
