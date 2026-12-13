#!/usr/bin/env node
/**
 * Draws the studio apps' store screenshots (app/studio-app/store/<id>/screenshots).
 *
 *   node scripts/studio-app-screenshots.mjs            every app
 *   node scripts/studio-app-screenshots.mjs host club  just these
 *
 * Input: real screens of each app, captured on an Android emulator (1080×2400,
 * status bar in demo mode at 10:00) into store/<id>/raw/<file>.png — see SHOTS
 * for which file is which. Each one is drawn the Duncit way: cream ground, a
 * two-colour headline, one line under it, an outlined red glyph with three
 * spark strokes, the screen in a phone frame and a red arc behind the phone.
 *
 * One drawing per store size (SIZES): the layout is designed on a 1080 wide
 * portrait canvas and scaled; a taller canvas gives the phone more room, a
 * wider one (tablets) keeps the layout centred. PNG, no alpha.
 *
 * Images are drawn with sharp from the server's install and the glyphs are
 * Material icons' own paths (Tech portal's install), as in
 * scripts/studio-app-assets.mjs. Run by hand; the output is committed.
 */
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const APP = join(ROOT, 'app/studio-app');
const sharp = createRequire(join(ROOT, 'server/package.json'))('sharp');
const { STUDIO_APPS, STUDIO_APP_IDS } = createRequire(join(APP, 'package.json'))('./variants.js');

/** The store sizes drawn (folder name → width × height). */
const SIZES = {
  'play-phone': [1080, 1920],
  'play-tablet': [1600, 2560], // Play's 7" and 10" tablet slots both take portrait 10:16
  'ios-6.9': [1320, 2868],
  'ios-6.5': [1284, 2778],
  'ipad-13': [2064, 2752],
};

/**
 * Store copy: one entry per screen, in store order. `raw` is the captured
 * screen (store/<id>/raw/<raw>.png), `glyph` a Material icon (outlined).
 */
const SHOTS = {
  venue: [
    { raw: '01-dashboard', top: 'Your Venue', accent: 'At A Glance', line: 'Requests, slots and earnings in one place.', glyph: 'DashboardOutlined' },
    { raw: '02-studio', top: 'Every Tool', accent: 'One Tap Away', line: 'Requests, calendar, settings and more.', glyph: 'StorefrontOutlined' },
    { raw: '03-pods', top: 'Every Pod', accent: 'At Your Venue', line: 'Upcoming, live and past pods with their guests.', glyph: 'EventAvailableOutlined' },
    { raw: '04-calendar', top: 'Plan Your', accent: 'Calendar', line: 'Block dates and mark holidays in a tap.', glyph: 'CalendarMonthOutlined' },
    { raw: '05-earnings', top: 'Track Every', accent: 'Rupee', line: 'Earnings and payouts, always up to date.', glyph: 'PaymentsOutlined' },
  ],
  host: [
    { raw: '01-dashboard', top: 'Host Pods', accent: 'You Love', line: 'Your pods, requests and earnings at a glance.', glyph: 'FavoriteBorder' },
    { raw: '02-create', top: 'Create A Pod', accent: 'In Minutes', line: 'Repeat a past pod or start from a category.', glyph: 'AddCircleOutlineOutlined' },
    { raw: '03-pods', top: 'All Your Pods', accent: 'In One List', line: 'Upcoming, live and past pods together.', glyph: 'EventAvailableOutlined' },
    { raw: '04-nearby', top: 'Find Venues', accent: 'Near You', line: 'Search by area and category, then ask them.', glyph: 'SearchOutlined' },
    { raw: '05-studio', top: 'Grow As', accent: 'A Host', line: 'Requests, sharing and every host tool.', glyph: 'InsightsOutlined' },
  ],
  club: [
    { raw: '01-dashboard', top: 'Run Your', accent: 'Clubs', line: 'Clubs, pods and bookings at a glance.', glyph: 'GroupsOutlined' },
    { raw: '02-clubs', top: 'Every Club', accent: 'In One Place', line: 'Pods, hosts and followers of each club.', glyph: 'StorefrontOutlined' },
    { raw: '03-monitoring', top: 'Keep Pods', accent: 'On Track', line: 'AI monitoring flags what needs you.', glyph: 'AutoAwesomeOutlined' },
    { raw: '04-change', top: 'Never Miss', accent: 'A Change', line: 'Date, time and venue changes in one list.', glyph: 'NotificationsNone' },
    { raw: '05-studio', top: 'Every Tool', accent: 'One Tap Away', line: 'Clubs, monitoring, Auto Pods and more.', glyph: 'DashboardOutlined' },
  ],
  brand: [
    { raw: '01-dashboard', top: 'Your Brand', accent: 'At A Glance', line: 'Orders, returns and stock in one place.', glyph: 'StorefrontOutlined' },
    { raw: '02-brands', top: 'All Your', accent: 'Brands', line: 'Register brands and track their review.', glyph: 'ReceiptLongOutlined' },
    { raw: '03-orders', top: 'Ship Orders', accent: 'On Time', line: 'Search every order by number or buyer.', glyph: 'LocalShippingOutlined' },
    { raw: '04-warehouses', top: 'Manage', accent: 'Pickups', line: 'The addresses your products ship from.', glyph: 'WarehouseOutlined' },
    { raw: '05-studio', top: 'Every Tool', accent: 'One Tap Away', line: 'Returns, integrations and refunds too.', glyph: 'AssignmentReturnOutlined' },
  ],
  gig: [
    { raw: '01-dashboard', top: 'Find Paid', accent: 'Gigs Near You', line: 'Or post one and hear from people who can do it.', glyph: 'WorkOutlineOutlined' },
    { raw: '02-browse', top: 'Discover', accent: 'Real Work', line: 'Browse gigs by city and category.', glyph: 'SearchOutlined' },
    { raw: '03-post', top: 'Need A Hand?', accent: 'Post A Gig', line: 'Pick a category and the roles you need.', glyph: 'AddCircleOutlineOutlined' },
    { raw: '04-mine', top: 'All Your Gigs', accent: 'In One List', line: 'Every gig you posted, in one place.', glyph: 'EventAvailableOutlined' },
    { raw: '05-account', top: 'Get Paid', accent: 'For Your Time', line: 'Verification and withdrawals built in.', glyph: 'PaymentsOutlined' },
  ],
};

/** Store artwork palette (as the feature graphic's): cream ground, ink text, brand red accent. */
const CREAM = '#fcefe6';
const INK = '#141414';
const INK_SOFT = '#4f4a47';
const RED = '#e8161e';
const FONT = 'Arial, Helvetica, sans-serif';

/** Design canvas width: every measure below is in these units. */
const DW = 1080;

const escapeXml = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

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

/** The `d` of every path in a Material icon module. */
function glyphPaths(name) {
  const file = join(ROOT, 'portals/tech/node_modules/@mui/icons-material', `${name}.js`);
  const paths = [...readFileSync(file, 'utf8').matchAll(/\bd: "([^"]+)"/g)].map((match) => match[1]);
  if (paths.length === 0) throw new Error(`No path found in ${file}`);
  return paths;
}

/** The red glyph (24 px icon scaled to `size`) at (x, y) with three spark strokes off its lower right. */
function glyph(name, x, y, size) {
  const k = size / 24;
  const paths = glyphPaths(name)
    .map((d) => `<path d="${d}" fill="${RED}"/>`)
    .join('');
  const sx = x + size * 0.92;
  const sy = y + size * 1.02;
  const sparks = [
    [0, 0.05, 0.02, 0.32],
    [0.12, 0, 0.32, 0.22],
    [0.16, -0.1, 0.4, -0.04],
  ]
    .map(
      ([x1, y1, x2, y2]) =>
        `<line x1="${sx + x1 * size}" y1="${sy + y1 * size}" x2="${sx + x2 * size}" y2="${sy + y2 * size}" stroke="${RED}" stroke-width="${size * 0.06}" stroke-linecap="round"/>`,
    )
    .join('');
  return `<g transform="translate(${x} ${y}) scale(${k})">${paths}</g>${sparks}`;
}

/** The layout of one canvas, in design units (canvas = DW × dh). */
function layout(width, height) {
  const scale = Math.min(width / DW, height / 1920);
  const dh = height / scale;
  const offsetX = (width / scale - DW) / 2;
  const headTop = 110;
  const phoneTop = 520;
  const bottomGap = 90;
  // The phone grows into a taller canvas, but never wider than 640 units.
  const innerH = Math.min(dh - phoneTop - bottomGap - 36, (640 - 36) * (2400 / 1080));
  const innerW = innerH * (1080 / 2400);
  return { scale, dh, offsetX, headTop, phoneTop, innerW, innerH };
}

/** The whole picture minus the screen itself, as SVG in design units. */
function frameSvg(shot, l, width, height) {
  const bezel = 18;
  const phoneW = l.innerW + bezel * 2;
  const phoneH = l.innerH + bezel * 2;
  const phoneX = l.offsetX + (DW - phoneW) / 2;
  const left = l.offsetX + 144;
  const arcTop = l.phoneTop + phoneH * 0.36;
  const radius = Math.max(1150, (l.offsetX * 2 + DW) * 0.75);
  const lines = wrap(shot.line, 30);
  // The headline fits the 620 units left of the glyph (about 0.6 em a letter), never more than 96 tall.
  const titleSize = Math.min(96, Math.floor(620 / (0.6 * Math.max(shot.top.length, shot.accent.length))));
  const title = `<text x="${left}" y="${l.headTop + 92}" font-family="${FONT}" font-size="${titleSize}" font-weight="700" letter-spacing="-3" fill="${INK}">${escapeXml(shot.top)}</text>
    <text x="${left}" y="${l.headTop + 190}" font-family="${FONT}" font-size="${titleSize}" font-weight="700" letter-spacing="-3" fill="${RED}">${escapeXml(shot.accent)}</text>`;
  const sub = lines
    .map((line, i) => `<text x="${left}" y="${l.headTop + 280 + i * 50}" font-family="${FONT}" font-size="40" fill="${INK_SOFT}">${escapeXml(line)}</text>`)
    .join('');
  const body = `<rect x="0" y="0" width="${l.offsetX * 2 + DW}" height="${l.dh}" fill="${CREAM}"/>
    <circle cx="${l.offsetX + DW / 2}" cy="${arcTop + radius}" r="${radius}" fill="${RED}"/>
    ${title}${sub}
    ${glyph(shot.glyph, l.offsetX + DW - 300, l.headTop + 110, 150)}
    <rect x="${phoneX}" y="${l.phoneTop}" width="${phoneW}" height="${phoneH}" rx="78" fill="#111"/>
    <rect x="${phoneX + phoneW}" y="${l.phoneTop + 170}" width="6" height="90" rx="3" fill="#111"/>
    <rect x="${phoneX + phoneW}" y="${l.phoneTop + 290}" width="6" height="140" rx="3" fill="#111"/>`;
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${l.offsetX * 2 + DW} ${l.dh}">${body}</svg>`,
  );
}

/** One store screenshot of one screen at one size. */
export async function drawShot(rawFile, shot, [width, height], outFile) {
  const l = layout(width, height);
  const innerW = Math.round(l.innerW * l.scale);
  const innerH = Math.round(l.innerH * l.scale);
  const radius = Math.round(62 * l.scale);
  const mask = Buffer.from(`<svg width="${innerW}" height="${innerH}"><rect width="${innerW}" height="${innerH}" rx="${radius}" fill="#fff"/></svg>`);
  const screen = await sharp(rawFile)
    .resize(innerW, innerH, { fit: 'cover', position: 'top' })
    .ensureAlpha()
    .composite([{ input: mask, blend: 'dest-in' }])
    .png()
    .toBuffer();
  const bezel = 18;
  const phoneX = l.offsetX + (DW - (l.innerW + bezel * 2)) / 2;
  const drawn = await sharp(frameSvg(shot, l, width, height))
    .composite([{ input: screen, left: Math.round((phoneX + bezel) * l.scale), top: Math.round((l.phoneTop + bezel) * l.scale) }])
    .png()
    .toBuffer();
  // sharp flattens before it composites, so the alpha the overlay brings back is dropped in a second pass: the stores refuse it.
  await sharp(drawn).flatten({ background: CREAM }).removeAlpha().png({ palette: true, quality: 95, compressionLevel: 9 }).toFile(outFile);
}

/** Every size of every screen of one app. */
async function drawApp(id) {
  const store = join(APP, 'store', id);
  for (const [size, dims] of Object.entries(SIZES)) {
    const out = join(store, 'screenshots', size);
    mkdirSync(out, { recursive: true });
    for (const [index, shot] of SHOTS[id].entries()) {
      const rawFile = join(store, 'raw', `${shot.raw}.png`);
      if (!existsSync(rawFile)) throw new Error(`${id}: missing ${rawFile}`);
      await drawShot(rawFile, shot, dims, join(out, `${String(index + 1).padStart(2, '0')}.png`));
    }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const wanted = process.argv.slice(2);
  for (const id of wanted.length ? wanted : STUDIO_APP_IDS) {
    if (!STUDIO_APPS[id]) throw new Error(`Unknown studio app "${id}" (one of ${STUDIO_APP_IDS.join(', ')})`);
    await drawApp(id);
    console.log(`${id}: ${SHOTS[id].length} screens × ${Object.keys(SIZES).length} sizes drawn`);
  }
}
