import { categoryService } from '../../category.service';
import { CategoryModel } from '../../category.model';

async function makeSuper(name = 'Dining') {
  return categoryService.create({ name, level: 'SUPER' });
}

describe('categoryService integration', () => {
  it('builds a SUPER -> CATEGORY -> SUB hierarchy', async () => {
    const sup = await makeSuper();
    expect(sup!.level).toBe('SUPER');
    expect(sup!.slug).toBe('dining');

    const cat = await categoryService.create({ name: 'Restaurants', level: 'CATEGORY', parent_id: sup!.id });
    expect(cat!.parent_id).toBe(sup!.id);

    const sub = await categoryService.create({ name: 'Cafe', level: 'SUB', parent_id: cat!.id });
    expect(sub!.parent_id).toBe(cat!.id);
  });

  it('enforces parent-level rules', async () => {
    const sup = await makeSuper();
    await expect(
      categoryService.create({ name: 'Bad', level: 'SUPER', parent_id: sup!.id })
    ).rejects.toThrow(/must not have a parent/i);

    const sub = await categoryService.create({ name: 'X', level: 'CATEGORY', parent_id: sup!.id });
    await expect(
      categoryService.create({ name: 'Y', level: 'CATEGORY', parent_id: sub!.id })
    ).rejects.toThrow(/parent must be a super/i);
  });

  it('prevents duplicate siblings', async () => {
    const sup = await makeSuper();
    await categoryService.create({ name: 'Pizza', level: 'CATEGORY', parent_id: sup!.id });
    await expect(
      categoryService.create({ name: 'Pizza', level: 'CATEGORY', parent_id: sup!.id })
    ).rejects.toThrow(/already exists/i);
  });

  it('lists, fetches and updates (re-slugging on rename)', async () => {
    const sup = await makeSuper('Events');
    const supers = await categoryService.list({ level: 'SUPER' });
    expect(supers).toHaveLength(1);
    expect((await categoryService.getById(sup!.id))?.name).toBe('Events');

    const updated = await categoryService.update(sup!.id, { name: 'Live Events' });
    expect(updated!.slug).toBe('live-events');
  });

  it('keeps a dark-mode icon beside the light one: trimmed, blank by default, cleared by blank', async () => {
    const plain = await makeSuper('Plain');
    expect(plain!.icon_dark).toBe('');

    const cat = await categoryService.create({
      name: 'Yoga',
      level: 'SUPER',
      icon: 'https://ik.imagekit.io/x/yoga-light.png',
      icon_dark: '  https://ik.imagekit.io/x/yoga-dark.png ',
    });
    expect(cat!.icon).toBe('https://ik.imagekit.io/x/yoga-light.png');
    expect(cat!.icon_dark).toBe('https://ik.imagekit.io/x/yoga-dark.png');

    // Changing another field leaves both icons alone.
    const renamed = await categoryService.update(cat!.id, { name: 'Yoga Flow' });
    expect(renamed!.icon_dark).toBe('https://ik.imagekit.io/x/yoga-dark.png');

    const swapped = await categoryService.update(cat!.id, { icon_dark: ' 🧘 ' });
    expect(swapped!.icon_dark).toBe('🧘');
    expect(swapped!.icon).toBe('https://ik.imagekit.io/x/yoga-light.png');

    const cleared = await categoryService.update(cat!.id, { icon_dark: '' });
    expect(cleared!.icon_dark).toBe('');
    expect((await CategoryModel.findById(cat!.id).lean())?.icon_dark).toBe('');
  });

  it('stores + normalises the CATEGORY icon layout and rejects it on other levels', async () => {
    const sup = await makeSuper('Games');
    const cat = await categoryService.create({
      name: 'Board',
      level: 'CATEGORY',
      parent_id: sup!.id,
      // width over the 200 cap is clamped; a missing position defaults to TOP.
      icon_layout_mweb: { position: 'LEFT', width: 300, height: 15 },
      icon_layout_native: { width: 24, height: 24 },
    });
    expect(cat!.icon_layout_mweb).toEqual({ position: 'LEFT', width: 200, height: 15 });
    expect(cat!.icon_layout_native).toEqual({ position: 'TOP', width: 24, height: 24 });

    // The layout is a CATEGORY-only concern — SUPER/SUB reject it.
    await expect(
      categoryService.create({
        name: 'NoLayout',
        level: 'SUB',
        parent_id: cat!.id,
        icon_layout_mweb: { position: 'TOP', width: 40, height: 40 },
      })
    ).rejects.toThrow(/only be configured on a category/i);

    // Update clears one surface (null) and changes the other.
    const updated = await categoryService.update(cat!.id, {
      icon_layout_mweb: null,
      icon_layout_native: { position: 'BOTTOM', width: 50, height: 50 },
    });
    expect(updated!.icon_layout_mweb).toBeNull();
    expect(updated!.icon_layout_native).toEqual({ position: 'BOTTOM', width: 50, height: 50 });
  });

  // min_pax describes the activity ("a doubles game needs 4"), so it belongs to
  // the SUB tier only and is bounded like the co-host cap.
  it('accepts min_pax on a SUB, and rejects it elsewhere or out of range', async () => {
    const sup = await makeSuper('Sports');
    const cat = await categoryService.create({ name: 'Racket', level: 'CATEGORY', parent_id: sup!.id });

    // Defaults to 0 — every existing sub-category keeps today's behaviour.
    const plain = await categoryService.create({ name: 'Singles', level: 'SUB', parent_id: cat!.id });
    expect(plain!.min_pax).toBe(0);

    const doubles = await categoryService.create({
      name: 'Doubles',
      level: 'SUB',
      parent_id: cat!.id,
      min_pax: 4,
    });
    expect(doubles!.min_pax).toBe(4);
    expect((await categoryService.update(doubles!.id, { min_pax: 6 }))!.min_pax).toBe(6);

    await expect(
      categoryService.create({ name: 'Bad tier', level: 'CATEGORY', parent_id: sup!.id, min_pax: 4 })
    ).rejects.toThrow(/only be configured on a sub-category/i);
    await expect(categoryService.update(doubles!.id, { min_pax: 51 })).rejects.toThrow(/between 0 and 50/i);
    await expect(categoryService.update(doubles!.id, { min_pax: -1 })).rejects.toThrow(/between 0 and 50/i);
    await expect(categoryService.update(doubles!.id, { min_pax: 2.5 })).rejects.toThrow(/between 0 and 50/i);
  });

  it('cascade-deletes a SUPER with its descendants', async () => {
    const sup = await makeSuper('Wipe');
    const cat = await categoryService.create({ name: 'Child', level: 'CATEGORY', parent_id: sup!.id });
    await categoryService.create({ name: 'Grand', level: 'SUB', parent_id: cat!.id });

    expect(await categoryService.remove(sup!.id)).toBe(true);
    expect(await CategoryModel.countDocuments()).toBe(0);
  });
});
