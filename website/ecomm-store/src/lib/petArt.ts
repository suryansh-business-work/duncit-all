/** The store's own pictures that show a dog or a cat, by the start of their file name. Packs, collars and the like stay still. */
const PET_ART = [
  'hero-',
  'cover-dog-harness',
  'cover-sweater',
  'dogs.',
  'cats.',
  'community-',
  'blog-cat',
  'blog-food',
  'blog-walk',
  'circle-harnesses',
  'circle-toys',
  'circle-wear',
  'icon-dog',
  'icon-cat',
] as const;

const FOLDER = '/store-art/';

/** Is this one of the bundled pictures of a pet? An operator's own upload is never one. */
export function isPetArt(src: string): boolean {
  const at = src.lastIndexOf(FOLDER);
  if (at < 0) return false;
  const file = src.slice(at + FOLDER.length);
  return PET_ART.some((name) => file.startsWith(name));
}
