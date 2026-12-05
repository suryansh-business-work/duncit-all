import type { Level } from '../queries';
import type { CategoryFieldErrors } from '../category/category.validation';

export type TabId = 'general' | 'appearance' | 'media' | 'hosting';

export type SectionId = 'basics' | 'about' | 'icon' | 'layout' | 'giftCard' | 'gallery' | 'groupSize' | 'challenges';

interface SectionDef {
  id: SectionId;
  tab: TabId;
  /** The FormState keys this section edits; an error on one marks the section. */
  fields: readonly string[];
  /** Levels the section is offered on; the server rejects its fields elsewhere. */
  levels?: readonly Level[];
}

/** In display order. Icon layout is CATEGORY-only; co-hosting and challenge tools SUB-only. */
const SECTIONS: readonly SectionDef[] = [
  { id: 'basics', tab: 'general', fields: ['name', 'sort_order', 'is_active'] },
  { id: 'about', tab: 'general', fields: ['description'] },
  { id: 'icon', tab: 'appearance', fields: ['icon', 'icon_dark'] },
  { id: 'layout', tab: 'appearance', fields: ['icon_layout_mweb', 'icon_layout_native'], levels: ['CATEGORY'] },
  { id: 'giftCard', tab: 'media', fields: ['gift_card_image_front', 'gift_card_image_back'] },
  { id: 'gallery', tab: 'media', fields: ['mediaText'] },
  { id: 'groupSize', tab: 'hosting', fields: ['min_pax', 'allow_co_hosts', 'max_co_hosts'], levels: ['SUB'] },
  { id: 'challenges', tab: 'hosting', fields: [], levels: ['SUB'] },
];

const TAB_ORDER: readonly TabId[] = ['general', 'appearance', 'media', 'hosting'];

export const sectionsFor = (level: Level) => SECTIONS.filter((s) => !s.levels || s.levels.includes(level));

export const tabsFor = (level: Level): TabId[] => {
  const present = new Set(sectionsFor(level).map((s) => s.tab));
  return TAB_ORDER.filter((tab) => present.has(tab));
};

/** `icon_layout_mweb.width` belongs to the section that owns `icon_layout_mweb`. */
const rootOf = (key: string) => key.split('.')[0];

export const sectionErrorCount = (section: SectionDef, errors: CategoryFieldErrors) =>
  Object.keys(errors).filter((key) => section.fields.includes(rootOf(key))).length;

export function errorCounts(level: Level, errors: CategoryFieldErrors) {
  const bySection = {} as Record<SectionId, number>;
  const byTab = {} as Record<TabId, number>;
  for (const section of sectionsFor(level)) {
    const count = sectionErrorCount(section, errors);
    bySection[section.id] = count;
    byTab[section.tab] = (byTab[section.tab] ?? 0) + count;
  }
  return { bySection, byTab };
}

/** The first section of each tab opens on its own; the rest wait to be asked. */
export const defaultExpanded = (level: Level): Set<SectionId> => {
  const open = new Set<SectionId>();
  const seenTabs = new Set<TabId>();
  for (const section of sectionsFor(level)) {
    if (seenTabs.has(section.tab)) continue;
    seenTabs.add(section.tab);
    open.add(section.id);
  }
  return open;
};
