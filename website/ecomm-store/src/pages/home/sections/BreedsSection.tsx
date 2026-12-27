import { BreedCircle } from '../../../components/breeds/BreedCircle';
import { useBreedVotes } from '../../../components/breeds/useBreedVotes';
import { Rail } from '../../../components/rail';
import { paths } from '../../../lib/paths';
import { useStoreT } from '../../../i18n';
import type { SectionProps } from './types';

/** BREEDS, "Which one is yours?": a row of breeds to tap, and the way to all of them. */
export function BreedsSection({ section }: Readonly<SectionProps>) {
  const { t } = useStoreT();
  const { mine, toggle, signedIn } = useBreedVotes();
  if (section.breeds.length === 0) return null;
  return (
    <Rail
      title={section.title || t('ecommStore.breeds.title')}
      subtitle={section.subtitle}
      viewAll={paths.breeds}
      cardWidth={{ xs: 116, md: 160 }}
      gap={{ xs: '16px', md: '28px' }}
      items={section.breeds.map((breed) => ({ key: breed.id, node: <BreedCircle breed={breed} mine={mine.includes(breed.id)} locked={!signedIn} onToggle={toggle} /> }))}
    />
  );
}
