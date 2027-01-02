import { StoreProductModel } from './storeProduct.model';
import { StoreCategoryModel, StorePetTypeModel } from './storeTaxonomy.model';
import type { ArtUrl } from './store.homeDesign.layout';

/** The design's cut-out cover for each product it was drawn for, by the product's page slug. */
export const PRODUCT_COVERS: Readonly<Record<string, string>> = {
  'dog-food': 'product-puppy-food.webp',
  'duncit-s-adult-dog-food': 'product-adult-food.webp',
  'cat-food': 'product-cat-food.webp',
  'duncit-wet-cat-food': 'product-wet-cat-food.webp',
  'duncit-wet-dog-food': 'product-wet-dog-food.webp',
  'duncit-chicken-jerky-dog-treats': 'product-jerky-treats.webp',
  'duncit-rubber-chew-bone': 'product-chew-bone.webp',
  'duncit-portable-pet-water-bottle': 'product-water-bottle.webp',
  'duncit-cotton-pet-bandana-pack-of-2': 'product-bandana.webp',
  'duncit-winter-knit-dog-sweater': 'product-sweater.webp',
  'duncit-feather-teaser-wand-cat-toy': 'product-teaser-wand.webp',
  'duncit-sisal-cat-scratching-post': 'product-scratching-post.webp',
  'duncit-chew-rope-toy-set': 'product-rope-toy.webp',
  'duncit-stainless-steel-pet-bowl': 'product-steel-bowl.webp',
  'duncit-cosy-orthopaedic-pet-bed': 'product-pet-bed.webp',
  'duncit-waterproof-dog-raincoat': 'product-raincoat.webp',
  'duncit-nylon-dog-leash-1-5-m': 'product-leash.webp',
  'duncit-cat-harness': 'product-cat-harness.webp',
  'duncit-dog-harness': 'product-dog-harness.webp',
  'duncit-cat-wipes': 'product-cat-wipes.webp',
  'duncit-dog-wipes': 'product-dog-wipes.webp',
  'duncit-purrfit-cat-collar': 'product-cat-collar.webp',
  'duncit-adjustable-nylon-dog-collar': 'product-dog-collar.webp',
};

/** The taller cut-out the approved home page's four shelf cards are drawn with. */
const PICK_COVERS: Readonly<Record<string, string>> = {
  'dog-food': 'cover-puppy-food.webp',
  'duncit-dog-harness': 'cover-dog-harness.webp',
  'duncit-dog-wipes': 'cover-dog-wipes.webp',
  'duncit-winter-knit-dog-sweater': 'cover-sweater.webp',
};

/** Puts each named picture in front of its product's photos, once; the ones already there move one place down. */
const coverWrites = (art: ArtUrl, covers: Readonly<Record<string, string>>) =>
  StoreProductModel.bulkWrite(
    Object.entries(covers).map(([slug, file]) => ({
      updateOne: {
        filter: { 'store.slug': slug, images: { $ne: art(file) } },
        update: { $push: { images: { $each: [art(file)], $position: 0 } } },
      },
    }))
  );

/** The four shelf cards get the taller cut-out. It is the same picture as their earlier cover, so that one leaves the gallery. */
export async function dressPicks(art: ArtUrl) {
  await StoreProductModel.bulkWrite(
    Object.keys(PICK_COVERS).map((slug) => ({ updateOne: { filter: { 'store.slug': slug }, update: { $pull: { images: art(PRODUCT_COVERS[slug]) } } } }))
  );
  await coverWrites(art, PICK_COVERS);
}

const PETS = [
  { slug: 'dogs', icon: 'icon-dog.webp', banner: 'dogs.webp' },
  { slug: 'cats', icon: 'icon-cat.webp', banner: 'cats.webp' },
] as const;

const CATEGORY_ART: Readonly<Record<string, string>> = {
  'pet-food': 'range-dog-food.webp',
  'cat-foods': 'range-cat-food.webp',
  'dogs-accessories': 'range-dog-gear.webp',
  'cat-accessories': 'range-cat-gear.webp',
};

/**
 * Gives the shelf one look: every product the design was drawn for gets its
 * cut-out as the cover, and the pets and aisles their own pictures. A product's
 * photos all stay, one place down, so nothing an operator uploaded is lost.
 */
export async function dressShelf(art: ArtUrl) {
  await coverWrites(art, PRODUCT_COVERS);
  await Promise.all([
    ...PETS.map((pet) => StorePetTypeModel.updateOne({ slug: pet.slug }, { $set: { icon_url: art(pet.icon), image_url: art(pet.banner) } })),
    ...Object.entries(CATEGORY_ART).map(([slug, file]) => StoreCategoryModel.updateOne({ slug }, { $set: { image_url: art(file), banner_url: art(file) } })),
  ]);
}
