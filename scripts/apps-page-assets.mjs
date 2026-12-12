#!/usr/bin/env node
/**
 * The images duncit.com/apps shows: each app's icon and its Play feature
 * graphic, as small WebP files in website/main-website/public/apps/<id>/.
 *
 *   node scripts/apps-page-assets.mjs
 *
 * The studio apps' art comes from app/studio-app/store/<id>/ (drawn by
 * scripts/studio-app-assets.mjs). The Duncit app's feature graphic is drawn
 * here with the same look, into app/mobile-app/store/, from its photo there
 * (Pexels 4920851, RDNE Stock project). Run by hand when any of them changes;
 * the output is committed.
 */
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { drawFeatureGraphic } from './studio-app-assets.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sharp = createRequire(join(ROOT, 'server/package.json'))('sharp');
const { STUDIO_APP_IDS } = createRequire(join(ROOT, 'app/studio-app/package.json'))('./variants.js');
const OUT = join(ROOT, 'website/main-website/public/apps');
const MEMBER_STORE = join(ROOT, 'app/mobile-app/store');

sharp.cache(false);

async function writeWeb(id, iconFile, featureFile) {
  const out = join(OUT, id);
  mkdirSync(out, { recursive: true });
  await sharp(iconFile).resize(256, 256).webp({ quality: 90 }).toFile(join(out, 'icon.webp'));
  await sharp(featureFile).resize(1024, 500).webp({ quality: 82 }).toFile(join(out, 'feature.webp'));
}

await drawFeatureGraphic({
  name: 'Duncit',
  tagline: 'Find pods near you, meet people and make real plans',
  photoFile: join(MEMBER_STORE, 'photo.jpg'),
  iconFile: join(ROOT, 'app/mobile-app/assets/icon.png'),
  outFile: join(MEMBER_STORE, 'feature-graphic.png'),
  byline: false,
});
await writeWeb('duncit', join(ROOT, 'app/mobile-app/assets/icon.png'), join(MEMBER_STORE, 'feature-graphic.png'));
console.log('duncit: feature graphic drawn, web images written');

for (const id of STUDIO_APP_IDS) {
  const store = join(ROOT, 'app/studio-app/store', id);
  await writeWeb(id, join(store, 'icon-512.png'), join(store, 'feature-graphic.png'));
  console.log(`${id}: web images written`);
}
