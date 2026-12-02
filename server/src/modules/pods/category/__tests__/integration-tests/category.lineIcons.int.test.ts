/**
 * The line-icon boot backfill and the field behind it, against the test DB.
 * The upload is replaced by a recorder: what is under test is which categories
 * get an icon, that nothing an admin set is overwritten, and that it runs once.
 */
import { categoryService } from '../../category.service';
import { CategoryModel } from '../../category.model';
import { backfillCategoryLineIcons } from '../../category.lineIcons.migration';
import { settingsService } from '@modules/platform/settings/settings.service';
import * as uploadService from '@modules/platform/upload/upload.service';

const cdn = (file: string) => `https://ik.imagekit.io/test/categories/line-icons/${file}.png`;

async function seedTree() {
  const forYou = await categoryService.create({ name: 'For You', level: 'SUPER' });
  const pets = await categoryService.create({ name: 'For Your Pet', level: 'SUPER' });
  const wellness = await categoryService.create({ name: 'Wellness', level: 'CATEGORY', parent_id: forYou!.id });
  const petWellness = await categoryService.create({ name: 'Wellness', level: 'CATEGORY', parent_id: pets!.id });
  const yoga = await categoryService.create({ name: 'Yoga', level: 'SUB', parent_id: wellness!.id });
  const unknown = await categoryService.create({ name: 'Kayaking', level: 'SUB', parent_id: wellness!.id });
  return { forYou, pets, wellness, petWellness, yoga, unknown };
}

describe('category line icons', () => {
  it('starts blank, and an admin can set and clear one (https only)', async () => {
    const { yoga } = await seedTree();
    expect(yoga!.line_icon_url).toBe('');
    const set = await categoryService.update(yoga!.id, { line_icon_url: 'https://ik.imagekit.io/x/yoga.png' });
    expect(set!.line_icon_url).toBe('https://ik.imagekit.io/x/yoga.png');
    await expect(categoryService.update(yoga!.id, { line_icon_url: 'http://x/yoga.png' })).rejects.toThrow('https://');
    const cleared = await categoryService.update(yoga!.id, { line_icon_url: '' });
    expect(cleared!.line_icon_url).toBe('');
  });

  it('fills every mapped blank category and the All tab, telling same-named categories apart', async () => {
    const tree = await seedTree();
    await settingsService.updateBranding({ app_name: 'Duncit' });
    const uploaded: string[] = [];
    const filled = await backfillCategoryLineIcons(async (file) => {
      uploaded.push(file);
      return cdn(file);
    });

    expect(filled).toBe(6); // 2 super + 2 Wellness + Yoga + the All tab; Kayaking has no icon
    const byId = async (id: string) => (await CategoryModel.findById(id).lean())?.line_icon_url;
    expect(await byId(tree.forYou!.id)).toBe(cdn('for_you'));
    expect(await byId(tree.pets!.id)).toBe(cdn('for_your_pet'));
    expect(await byId(tree.wellness!.id)).toBe(cdn('wellness'));
    expect(await byId(tree.petWellness!.id)).toBe(cdn('pet_wellness'));
    expect(await byId(tree.yoga!.id)).toBe(cdn('yoga'));
    expect(await byId(tree.unknown!.id)).toBe('');
    expect((await settingsService.getBranding()).home_all_vibe_line_icon_url).toBe(cdn('all'));
    // `icon` (what older app versions draw) is never touched.
    expect((await CategoryModel.findById(tree.yoga!.id).lean())?.icon).toBe('');
    expect(new Set(uploaded).size).toBe(uploaded.length);
  });

  it('never replaces an icon an admin picked, and a second run changes nothing', async () => {
    const tree = await seedTree();
    await settingsService.updateBranding({ app_name: 'Duncit' });
    await categoryService.update(tree.yoga!.id, { line_icon_url: 'https://ik.imagekit.io/admin/yoga.png' });
    const upload = jest.fn(async (file: string) => cdn(file));

    await backfillCategoryLineIcons(upload);
    expect((await CategoryModel.findById(tree.yoga!.id).lean())?.line_icon_url).toBe('https://ik.imagekit.io/admin/yoga.png');
    expect(upload).not.toHaveBeenCalledWith('yoga');

    upload.mockClear();
    await expect(backfillCategoryLineIcons(upload)).resolves.toBe(0);
    expect(upload).not.toHaveBeenCalled();
  });

  it('uploads a shared icon once when two categories match it (a Yoga under each Wellness)', async () => {
    const tree = await seedTree();
    const petYoga = await categoryService.create({ name: 'Yoga', level: 'SUB', parent_id: tree.petWellness!.id });
    const upload = jest.fn(async (file: string) => cdn(file));
    await backfillCategoryLineIcons(upload);
    expect(upload.mock.calls.filter(([file]) => file === 'yoga')).toHaveLength(1);
    expect((await CategoryModel.findById(petYoga!.id).lean())?.line_icon_url).toBe(cdn('yoga'));
  });

  it('uploads the bundled files through ImageKit when the boot calls it with no uploader', async () => {
    const tree = await seedTree();
    const spy = jest
      .spyOn(uploadService, 'uploadToImagekit')
      .mockImplementation(async (opts) => ({ url: cdn(String(opts.fileName).replace('.png', '')), fileId: 'f' }));
    try {
      await backfillCategoryLineIcons();
      expect(spy).toHaveBeenCalledWith(expect.objectContaining({ fileName: 'yoga.png', folder: '/categories/line-icons' }));
      expect((await CategoryModel.findById(tree.yoga!.id).lean())?.line_icon_url).toBe(cdn('yoga'));
    } finally {
      spy.mockRestore();
    }
  });

  it('skips the All tab when there is no branding document yet', async () => {
    await seedTree();
    const upload = jest.fn(async (file: string) => cdn(file));
    await backfillCategoryLineIcons(upload);
    expect(upload).not.toHaveBeenCalledWith('all');
  });

  it('leaves the categories as they were when an upload fails, so the next boot retries', async () => {
    const tree = await seedTree();
    await expect(
      backfillCategoryLineIcons(async () => {
        throw new Error('ImageKit unreachable');
      }),
    ).rejects.toThrow('ImageKit unreachable');
    expect((await CategoryModel.findById(tree.forYou!.id).lean())?.line_icon_url).toBe('');
  });
});
