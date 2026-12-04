import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { CategoryModel } from './category.model';
import { BrandingModel } from '@modules/platform/settings/settings.model';
import { uploadToImagekit } from '@modules/platform/upload/upload.service';

/**
 * Boot backfill: the one-colour line icons of the colour-theme redesign.
 *
 * Each icon is a 512×512 white-on-transparent PNG bundled with the server
 * (services/_assets/category-line-icons, copied to dist by copy-assets.js),
 * drawn from one icon family so every chip reads as one set. A category is
 * matched by level, name and parent name — ids differ between staging and
 * production — and only a category whose `line_icon_url` is still BLANK is
 * filled, so an icon an admin picked is never replaced and a second boot
 * changes nothing. The write is conditional on the field still being blank,
 * so two instances booting together cannot both store an icon.
 *
 * `icon` is left untouched: app versions that draw it as-is keep working.
 */
export const LINE_ICON_DIR = path.resolve(__dirname, '../../../services/_assets/category-line-icons');
const FOLDER = '/categories/line-icons';

type Level = 'SUPER' | 'CATEGORY' | 'SUB';

/** level|name|parent name → icon file (without .png). */
export const LINE_ICONS: ReadonlyArray<{ level: Level; name: string; parent?: string; file: string }> = [
  { level: 'SUPER', name: 'For You', file: 'for_you' },
  { level: 'SUPER', name: 'For Your Pet', file: 'for_your_pet' },
  { level: 'CATEGORY', name: 'Creative', parent: 'For You', file: 'creative' },
  { level: 'CATEGORY', name: 'Cultural', parent: 'For You', file: 'cultural' },
  { level: 'CATEGORY', name: 'Games', parent: 'For You', file: 'games' },
  { level: 'CATEGORY', name: 'Outdoors', parent: 'For You', file: 'outdoors' },
  { level: 'CATEGORY', name: 'Sports', parent: 'For You', file: 'sports' },
  { level: 'CATEGORY', name: 'Wellness', parent: 'For You', file: 'wellness' },
  { level: 'CATEGORY', name: 'Health', parent: 'For Your Pet', file: 'pet_health' },
  { level: 'CATEGORY', name: 'Pet Grooming', parent: 'For Your Pet', file: 'pet_grooming' },
  { level: 'CATEGORY', name: 'Playzone', parent: 'For Your Pet', file: 'playzone' },
  { level: 'CATEGORY', name: 'Wellness', parent: 'For Your Pet', file: 'pet_wellness' },
  { level: 'SUB', name: 'Art', parent: 'Creative', file: 'art' },
  { level: 'SUB', name: 'Dance', parent: 'Creative', file: 'dance' },
  { level: 'SUB', name: 'Music', parent: 'Creative', file: 'music' },
  { level: 'SUB', name: 'Photography', parent: 'Creative', file: 'photography' },
  { level: 'SUB', name: 'Social IRL', parent: 'Creative', file: 'social_irl' },
  { level: 'SUB', name: 'Board Games', parent: 'Games', file: 'board_games' },
  { level: 'SUB', name: 'E-Gaming', parent: 'Games', file: 'e_gaming' },
  { level: 'SUB', name: 'Quiz', parent: 'Games', file: 'quiz' },
  { level: 'SUB', name: 'Badminton', parent: 'Sports', file: 'badminton' },
  { level: 'SUB', name: 'Box Cricket', parent: 'Sports', file: 'box_cricket' },
  { level: 'SUB', name: 'Cricket', parent: 'Sports', file: 'cricket' },
  { level: 'SUB', name: 'Pickleball', parent: 'Sports', file: 'pickleball' },
  { level: 'SUB', name: 'Journaling', parent: 'Wellness', file: 'journaling' },
  { level: 'SUB', name: 'Mindfulness', parent: 'Wellness', file: 'mindfulness' },
  { level: 'SUB', name: 'Yoga', parent: 'Wellness', file: 'yoga' },
  { level: 'SUB', name: 'Dog Grooming', parent: 'Pet Grooming', file: 'dog_grooming' },
];

/** The "All" tab's icon, kept on Branding. */
export const ALL_TAB_ICON = 'all';

const key = (level: string, name: string, parent = '') =>
  `${level}|${name.trim().toLowerCase()}|${parent.trim().toLowerCase()}`;
const ICON_BY_KEY = new Map(LINE_ICONS.map((icon) => [key(icon.level, icon.name, icon.parent), icon.file]));

const BLANK = { $in: ['', null] };

type Upload = (file: string) => Promise<string>;

/** The GraphQL code an error carries, if any. */
const errorCode = (error: unknown) =>
  (error as { extensions?: { code?: unknown } } | null)?.extensions?.code;

/**
 * Upload one bundled icon and answer its URL: ImageKit's CDN where the server
 * has an ImageKit account, else the VPS media store. A server with no ImageKit
 * entry (staging) refused every icon with CONFIG_ERROR at each boot and filled
 * nothing; the VPS store needs no account, so the icons land there instead.
 * Any other failure still fails the run, so the next boot tries again.
 */
export const uploadLineIcon: Upload = async (file) => {
  const fileBytes = await readFile(path.join(LINE_ICON_DIR, `${file}.png`));
  const opts = {
    fileBytes,
    fileName: `${file}.png`,
    folder: FOLDER,
    meta: { surface: 'SYSTEM', source: 'UPLOAD', mimeType: 'image/png' },
  } as const;
  try {
    return (await uploadToImagekit(opts)).url;
  } catch (error) {
    if (errorCode(error) !== 'CONFIG_ERROR') throw error;
    return (await uploadToImagekit({ ...opts, storage: 'VPS' })).url;
  }
};

/**
 * Fill every blank `line_icon_url` this server has an icon for, and the All
 * tab's. Returns how many were filled. Each icon file is uploaded at most once
 * per run, even when two categories share it.
 */
export async function backfillCategoryLineIcons(upload: Upload = uploadLineIcon): Promise<number> {
  const all = await CategoryModel.find({}, { name: 1, level: 1, parent_id: 1, line_icon_url: 1 }).lean<
    { _id: unknown; name: string; level: string; parent_id?: unknown; line_icon_url?: string | null }[]
  >();
  const nameById = new Map(all.map((c) => [String(c._id), c.name]));
  const urls = new Map<string, string>();
  const urlFor = async (file: string) => {
    const known = urls.get(file);
    if (known) return known;
    const url = await upload(file);
    urls.set(file, url);
    return url;
  };

  let filled = 0;
  for (const category of all) {
    if (category.line_icon_url) continue;
    const parent = category.parent_id ? nameById.get(String(category.parent_id)) : undefined;
    const file = ICON_BY_KEY.get(key(category.level, category.name, parent));
    if (!file) continue;
    const url = await urlFor(file);
    const res = await CategoryModel.updateOne({ _id: category._id, line_icon_url: BLANK }, { $set: { line_icon_url: url } });
    filled += res.modifiedCount;
  }

  const branding = await BrandingModel.findOne({ singleton_key: 'branding' }, { home_all_vibe_line_icon_url: 1 }).lean<{
    home_all_vibe_line_icon_url?: string | null;
  }>();
  if (branding && !branding.home_all_vibe_line_icon_url) {
    const url = await urlFor(ALL_TAB_ICON);
    const res = await BrandingModel.updateOne(
      { singleton_key: 'branding', home_all_vibe_line_icon_url: BLANK },
      { $set: { home_all_vibe_line_icon_url: url } },
    );
    filled += res.modifiedCount;
  }
  return filled;
}
