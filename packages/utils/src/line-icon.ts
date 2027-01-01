/**
 * The catalogue's line icons are one flat colour on a transparent ground, so
 * both apps paint them in the theme's own colour instead of the file's. Any
 * other picture (a photo, a colourful badge) is drawn as it was uploaded.
 */
const LINE_ICON_FOLDER = '/categories/line_icons/';

export const isLineIcon = (url: string | null | undefined): boolean =>
  (url ?? '').includes(LINE_ICON_FOLDER);
