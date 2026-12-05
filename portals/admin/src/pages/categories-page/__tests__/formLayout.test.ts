import { describe, expect, it } from 'vitest';
import { defaultExpanded, errorCounts, sectionsFor, tabsFor } from '../CategoryFormDialog/formLayout';

describe('category dialog layout', () => {
  it('offers each level only the sections the server accepts from it', () => {
    expect(sectionsFor('SUPER').map((s) => s.id)).toEqual(['basics', 'about', 'icon', 'giftCard', 'gallery']);
    expect(sectionsFor('CATEGORY').map((s) => s.id)).toEqual(['basics', 'about', 'icon', 'layout', 'giftCard', 'gallery']);
    expect(sectionsFor('SUB').map((s) => s.id)).toEqual([
      'basics',
      'about',
      'icon',
      'giftCard',
      'gallery',
      'groupSize',
      'challenges',
    ]);
  });

  it('shows a tab only when it has a section on that level', () => {
    expect(tabsFor('SUPER')).toEqual(['general', 'appearance', 'media']);
    expect(tabsFor('CATEGORY')).toEqual(['general', 'appearance', 'media']);
    expect(tabsFor('SUB')).toEqual(['general', 'appearance', 'media', 'hosting']);
  });

  it('opens the first section of every tab', () => {
    expect([...defaultExpanded('SUB')]).toEqual(['basics', 'icon', 'giftCard', 'groupSize']);
    expect([...defaultExpanded('CATEGORY')]).toEqual(['basics', 'icon', 'giftCard']);
  });

  it('adds each error to its section and to that section’s tab, nested keys included', () => {
    const { bySection, byTab } = errorCounts('CATEGORY', {
      name: 'x',
      sort_order: 'x',
      'icon_layout_native.width': 'x',
      mediaText: 'x',
    });
    expect(bySection).toMatchObject({ basics: 2, about: 0, icon: 0, layout: 1, giftCard: 0, gallery: 1 });
    expect(byTab).toEqual({ general: 2, appearance: 1, media: 1 });
  });

  it('counts nothing for an error the level has no section for', () => {
    const { byTab } = errorCounts('SUPER', { min_pax: 'x' });
    expect(byTab).toEqual({ general: 0, appearance: 0, media: 0 });
  });
});
