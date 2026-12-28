import type { AnyBulkWriteOperation } from 'mongoose';
import { StoreProductModel } from './storeProduct.model';
import { StoreHomeSectionModel, type IStoreHomeSection, type IStoreSectionItem } from './storeMerch.model';
import { HERO_SLIDES, slideOf, type ArtUrl } from './store.homeDesign.layout';

type Slide = ReturnType<typeof slideOf>;

/** The first design's slides, by the picture and title they were given, and the slide each becomes. */
const REDRAWN = [
  { file: 'product-sweater.webp', title: 'Shivers on winter walks?', slide: HERO_SLIDES.walk },
  { file: 'hero-food.webp', title: 'Puppy won’t finish the bowl?', slide: HERO_SLIDES.meal },
  { file: 'hero-cats.webp', title: 'Who’s at home with you?', slide: HERO_SLIDES.home },
] as const;

/**
 * Gives the store's own hero slides their new pictures and tab names. A slide
 * an operator gave another picture or title is theirs, and stays as it is; so
 * do the button and link of one that keeps its place.
 */
export async function redrawHero(art: ArtUrl) {
  const heroes = await StoreHomeSectionModel.find({ kind: 'HERO_SLIDER' }).lean<IStoreHomeSection[]>();
  const harness = await StoreProductModel.exists({ status: 'PUBLISHED', 'store.slug': 'duncit-dog-harness' });
  const redraw = (item: IStoreSectionItem): IStoreSectionItem => {
    const old = REDRAWN.find((r) => item.image_url.endsWith(`/store-art/${r.file}`) && item.title === r.title);
    if (!old || (old.slide === HERO_SLIDES.walk && !harness)) return item;
    const next: Slide = slideOf(art, old.slide);
    if (old.slide === HERO_SLIDES.walk) return { ...item, ...next };
    return { ...item, eyebrow: item.eyebrow || next.eyebrow, image_url: next.image_url, dark_image_url: next.dark_image_url };
  };
  const writes: AnyBulkWriteOperation<IStoreHomeSection>[] = heroes.map((hero) => ({ updateOne: { filter: { _id: hero._id }, update: { $set: { items: hero.items.map(redraw) } } } }));
  if (writes.length > 0) await StoreHomeSectionModel.bulkWrite(writes);
}
