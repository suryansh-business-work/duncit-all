import { categoriesForPet } from '../../../../components/header/navigation';
import type { StoreHomeSection } from '../../../../graphql/catalog';
import type { StoreCategoryNode, StoreNavigation, StorePetType } from '../../../../graphql/settings';
import { paths } from '../../../../lib/paths';

/** How many aisles fit beside a pet's name. */
const MAX_AISLES = 3;

/** What a "Shop by pet" tile shows, from an operator's tile or a pet type. */
export interface PetTileData {
  id: string;
  title: string;
  subtitle: string;
  image_url: string;
  dark_image_url: string;
  link: string;
  aisles: { id: string; label: string; link: string }[];
}

/** "Dog Foods" beside the heading "Dogs" reads "Foods": the pet is already named. */
export function aisleLabel(aisle: string, pet: string): string {
  const stem = pet.toLowerCase().replace(/s$/, '');
  const [first = '', ...rest] = aisle.split(' ');
  const word = first.toLowerCase().replace(/s$/, '');
  if (rest.length === 0 || word !== stem) return aisle;
  const label = rest.join(' ');
  return label.charAt(0).toUpperCase() + label.slice(1);
}

const aislesOf = (categories: StoreCategoryNode[], pet: Pick<StorePetType, 'id' | 'name'>) =>
  categoriesForPet(categories, pet.id)
    .slice(0, MAX_AISLES)
    .map((c) => ({ id: c.id, label: aisleLabel(c.name, pet.name), link: paths.category(c.slug) }));

/** The operator's own tiles when the section has any, else one per pet type; a tile that opens a pet's page lists that pet's aisles. */
export function petTiles(section: StoreHomeSection, nav: StoreNavigation): PetTileData[] {
  if (section.items.length > 0) {
    return section.items.map((item) => {
      const link = item.link || paths.shop;
      const pet = nav.pet_types.find((p) => paths.petType(p.slug) === link);
      return { id: item.id, title: item.title, subtitle: item.subtitle, image_url: item.image_url, dark_image_url: item.dark_image_url, link, aisles: pet ? aislesOf(nav.categories, pet) : [] };
    });
  }
  return section.pet_types.map((pet) => ({
    id: pet.id,
    title: pet.name,
    subtitle: '',
    image_url: pet.image_url || pet.icon_url,
    dark_image_url: '',
    link: paths.petType(pet.slug),
    aisles: aislesOf(nav.categories, pet),
  }));
}
