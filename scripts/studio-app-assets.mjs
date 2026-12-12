#!/usr/bin/env node
/**
 * Draws the studio apps' icons and store graphics (app/studio-app).
 *
 *   node scripts/studio-app-assets.mjs            every app
 *   node scripts/studio-app-assets.mjs host club  just these
 *
 * Venue Studio's own icons (app/studio-app/assets/*.png) were drawn by hand and
 * shipped; they are never redrawn here. Host, Club Admin, Brand and Gig Jobs
 * get the same look — the brand red from app.json, a gradient, a white glyph
 * and two sparkles — with their own glyph, in assets/<id>/, at Venue Studio's
 * sizes. Every app (Venue too) gets its store graphics in store/<id>/: the
 * 512 px Play icon and the 1024×500 Play feature graphic (cream, with the
 * app's photo from store/<id>/photo.jpg, see PHOTO), which the Tech portal's
 * Store listing uploads.
 *
 * The glyphs are Material icons' own paths (@mui/icons-material, from the
 * Tech portal's install) — the same glyphs the apps show beside their name.
 * Images are drawn with sharp from the server's install. Neither is a root
 * dependency: this runs by hand when an icon changes, and its output is
 * committed.
 */
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const APP = join(ROOT, 'app/studio-app');
const sharp = createRequire(join(ROOT, 'server/package.json'))('sharp');
const { STUDIO_APPS, STUDIO_APP_IDS } = createRequire(join(APP, 'package.json'))('./variants.js');

/** Each app's glyph: a Material icon (filled), by its @mui/icons-material file name. */
const GLYPH = { host: 'MicExternalOn', club: 'Groups', brand: 'Storefront', gig: 'Work' };

/** One line under the name on the feature graphic — store copy, kept with the graphic it is drawn into. */
const TAGLINE = {
  venue: 'Bookings, pods, food orders and earnings for your venue',
  host: 'Host pods, answer requests and track your earnings',
  club: 'Run your clubs, their pods and Auto Pods in one place',
  brand: 'Orders, returns, warehouses and integrations for your brand',
  gig: 'Find paid gigs near you, or post one',
};

const BRAND = JSON.parse(readFileSync(join(APP, 'app.json'), 'utf8')).expo.android.adaptiveIcon.backgroundColor;

/** The brand colour a share darker, for the bottom of the gradient. */
function darker(hex, share) {
  const n = Number.parseInt(hex.slice(1), 16);
  const channel = (shift) => Math.round(((n >> shift) & 255) * (1 - share));
  return `#${[16, 8, 0].map((shift) => channel(shift).toString(16).padStart(2, '0')).join('')}`;
}

/** The `d` of every path in a Material icon module. */
function glyphPaths(name) {
  const file = join(ROOT, 'portals/tech/node_modules/@mui/icons-material', `${name}.js`);
  const paths = [...readFileSync(file, 'utf8').matchAll(/\bd: "([^"]+)"/g)].map((match) => match[1]);
  if (paths.length === 0) throw new Error(`No path found in ${file}`);
  return paths;
}

/** A four-point sparkle centred at (x, y). */
const sparkle = (x, y, r) =>
  `M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z`;

/** The white glyph and sparkles on a 1024 square, scaled to `scale` of the square. */
function artwork(id, scale) {
  const size = 1024 * scale;
  const offset = (1024 - size) / 2;
  const paths = glyphPaths(GLYPH[id])
    .map((d) => `<path d="${d}" fill="#fff"/>`)
    .join('');
  const sparkles = [sparkle(792, 218, 70), sparkle(846, 334, 36)]
    .map((d) => `<path d="${d}" fill="#fff"/>`)
    .join('');
  return `<g transform="translate(${offset} ${offset}) scale(${scale})">
    <g transform="translate(232 232) scale(23.3)">${paths}</g>${sparkles}</g>`;
}

const gradient = (id) => `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="${BRAND}"/><stop offset="1" stop-color="${darker(BRAND, 0.12)}"/></linearGradient></defs>`;

const svg = (width, height, body) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`);

const png = (input, size, file) => sharp(input).resize(size, size).png().toFile(file);

/** The launcher, adaptive, splash, notification and web icons of one app, at Venue Studio's sizes. */
async function drawAppIcons(id) {
  const out = join(APP, 'assets', id);
  mkdirSync(out, { recursive: true });
  const icon = svg(1024, 1024, `${gradient('bg')}<rect width="1024" height="1024" fill="url(#bg)"/>${artwork(id, 1)}`);
  // Android masks the adaptive foreground to its middle two thirds: keep the art inside it.
  const foreground = svg(1024, 1024, artwork(id, 0.62));
  const bare = svg(1024, 1024, artwork(id, 1));
  await sharp(icon).flatten().png().toFile(join(out, 'icon.png'));
  await png(foreground, 1024, join(out, 'adaptive-icon-foreground.png'));
  await png(foreground, 1024, join(out, 'adaptive-icon-monochrome.png'));
  await png(bare, 600, join(out, 'splash-icon.png'));
  await png(bare, 96, join(out, 'notification-icon.png'));
  await png(icon, 196, join(out, 'favicon.png'));
}

const FONT = 'Arial, Helvetica, sans-serif';

/**
 * The feature graphic's palette: a warm cream ground and espresso text, so the
 * brand red stays an accent (the icon tile, one rule, "BY DUNCIT") rather than
 * the whole banner. Store artwork only; the apps themselves use the theme tokens.
 */
const CREAM = '#fbf4e8';
const CREAM_DEEP = '#f2e4cf';
const INK = '#2a1a12';
const INK_SOFT = '#5e4b3f';

/**
 * Each app's photo (store/<id>/photo.jpg), from Pexels: free to use, credit
 * appreciated. The Pexels photo id and photographer, for the listing's credits.
 */
const PHOTO = {
  venue: { pexels: 33454120, by: 'Đan Thy Nguyễn Mai' },
  host: { pexels: 40895285, by: 'Vitaly Gariev' },
  club: { pexels: 4778632, by: 'cottonbro studio' },
  brand: { pexels: 7289707, by: 'Kampus Production' },
  gig: { pexels: 4349746, by: 'Ketut Subiyanto' },
};

const TEXT_X = 64;
const TEXT_WIDTH = 400;
const PHOTO_X = 470;

/** Splits a line into lines of at most `max` letters, at spaces. */
function wrap(line, max) {
  const lines = [''];
  for (const word of line.split(' ')) {
    const last = lines.at(-1);
    if (last && `${last} ${word}`.length > max) lines.push(word);
    else lines[lines.length - 1] = last ? `${last} ${word}` : word;
  }
  return lines;
}

/** As few lines as `max` letters allow, then as even as they can be (no one-word last line). */
function balancedWrap(line, max) {
  const count = wrap(line, max).length;
  for (let width = 12; width < max; width += 1) {
    const lines = wrap(line, width);
    if (lines.length === count) return lines;
  }
  return wrap(line, max);
}

const escapeXml = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/** The app's photo filling the right of the banner, fading into the cream on its left edge. */
async function photoPanel(photoFile) {
  const width = 1024 - PHOTO_X;
  const fade = svg(
    width,
    500,
    `<defs><linearGradient id="f" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="0.3" stop-color="#fff"/></linearGradient></defs><rect width="${width}" height="500" fill="url(#f)"/>`,
  );
  return sharp(photoFile)
    .resize(width, 500, { fit: 'cover', position: 'attention' })
    .ensureAlpha()
    .composite([{ input: fade, blend: 'dest-in' }])
    .png()
    .toBuffer();
}

/**
 * A Play feature graphic (1024×500, no alpha): the name, a tagline and the
 * icon on cream, the photo on the right. Also draws the Duncit app's own
 * (scripts/apps-page-assets.mjs).
 */
export async function drawFeatureGraphic({ name, tagline: line, photoFile, iconFile, outFile, byline = true }) {
  const tile = await sharp(iconFile)
    .resize(112, 112)
    .composite([{ input: svg(112, 112, '<rect width="112" height="112" rx="26" fill="#fff"/>'), blend: 'dest-in' }])
    .png()
    .toBuffer();
  // The name fits the text column (about 0.58 em per letter), never more than 54 px tall.
  const nameSize = Math.min(54, Math.floor(TEXT_WIDTH / (0.58 * name.length)));
  const tagline = balancedWrap(line, 32)
    .map((line, index) => `<tspan x="${TEXT_X}" dy="${index === 0 ? 0 : 34}">${escapeXml(line)}</tspan>`)
    .join('');
  const body = `<rect width="1024" height="500" fill="${CREAM}"/>
    <circle cx="-60" cy="560" r="170" fill="${CREAM_DEEP}"/>
    <circle cx="430" cy="-70" r="120" fill="${CREAM_DEEP}" fill-opacity="0.7"/>
    <rect x="${TEXT_X + 4}" y="72" width="112" height="112" rx="26" fill="${INK}" fill-opacity="0.1"/>
    <text x="${TEXT_X}" y="250" font-family="${FONT}" font-size="${nameSize}" font-weight="700" fill="${INK}">${escapeXml(name)}</text>
    <rect x="${TEXT_X}" y="272" width="56" height="6" rx="3" fill="${BRAND}"/>
    <text x="${TEXT_X}" y="320" font-family="${FONT}" font-size="25" fill="${INK_SOFT}">${tagline}</text>
    ${byline ? `<text x="${TEXT_X}" y="446" font-family="${FONT}" font-size="20" font-weight="700" fill="${BRAND}" letter-spacing="1">BY DUNCIT</text>` : ""}`;
  await sharp(svg(1024, 500, body))
    .composite([
      { input: await photoPanel(photoFile), left: PHOTO_X, top: 0 },
      { input: tile, left: TEXT_X, top: 66 },
    ])
    .flatten({ background: CREAM })
    .png()
    .toFile(outFile);
}

/** The Play icon (512, no alpha) and the Play feature graphic of one studio app. */
async function drawStoreGraphics(id) {
  const out = join(APP, 'store', id);
  mkdirSync(out, { recursive: true });
  const iconFile = join(APP, STUDIO_APPS[id].assets, 'icon.png');
  await sharp(iconFile).resize(512, 512).flatten().png().toFile(join(out, 'icon-512.png'));
  await drawFeatureGraphic({
    name: STUDIO_APPS[id].name,
    tagline: TAGLINE[id],
    photoFile: join(out, 'photo.jpg'),
    iconFile,
    outFile: join(out, 'feature-graphic.png'),
  });
}

// Run by hand; imported (drawFeatureGraphic) it draws nothing on its own.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const wanted = process.argv.slice(2);
  const ids = wanted.length ? wanted : STUDIO_APP_IDS;
  for (const id of ids) {
    if (!STUDIO_APPS[id]) throw new Error(`Unknown studio app "${id}" (one of ${STUDIO_APP_IDS.join(', ')})`);
    if (id !== 'venue') await drawAppIcons(id);
    await drawStoreGraphics(id);
    console.log(`${id}: icons${id === 'venue' ? ' kept' : ' drawn'}, store graphics drawn`);
  }
}
