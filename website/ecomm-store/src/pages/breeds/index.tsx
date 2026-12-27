import { useState } from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Alert, Box, ButtonBase, Link, Stack, Typography } from '@mui/material';
import { Loader } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';

import { BreedCircle } from '../../components/breeds/BreedCircle';
import { useBreedVotes } from '../../components/breeds/useBreedVotes';
import { STORE_BREEDS, type StoreBreed, type StoreBreedPet } from '../../graphql/breeds';
import { paths } from '../../lib/paths';
import { usePageSeo } from '../../lib/usePageSeo';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';
import { filterChipSx } from '../shelf/filter-bar/chipSx';
import { ShelfHeading } from '../shelf/ShelfHeading';

const PETS: { pet: StoreBreedPet; slug: string; labelKey: string }[] = [
  { pet: 'DOG', slug: '', labelKey: 'ecommStore.breeds.dogs' },
  { pet: 'CAT', slug: 'cats', labelKey: 'ecommStore.breeds.cats' },
];

/** Dogs or cats, kept in the address so a list can be shared. */
function PetSwitch({ shown }: Readonly<{ shown: StoreBreedPet }>) {
  const { t } = useStoreT();
  return (
    <Stack component="nav" direction="row" aria-label={t('ecommStore.breeds.pets')} sx={{ gap: '10px' }}>
      {PETS.map(({ pet, slug, labelKey }) => (
        <ButtonBase key={pet} component={RouterLink} to={slug ? `${paths.breeds}?pet=${slug}` : paths.breeds} replace preventScrollReset aria-current={pet === shown ? 'page' : undefined} sx={filterChipSx(pet === shown)}>
          {t(labelKey)}
        </ButtonBase>
      ))}
    </Stack>
  );
}

/** The breed most people have, once anybody has said so. */
const leaderOf = (breeds: StoreBreed[]): StoreBreed | undefined => breeds.filter((breed) => breed.votes > 0).sort((a, b) => b.votes - a.votes)[0];

/** /breeds: every breed as a round photo. One tap says "I have one" and counts it. */
export function BreedsPage() {
  const { t } = useStoreT();
  usePageSeo(t('ecommStore.breeds.title'), t('ecommStore.breeds.intro'));
  const [params] = useSearchParams();
  const { data, loading, error } = useQuery(STORE_BREEDS);
  const { mine, toggle } = useBreedVotes();
  const [last, setLast] = useState('');
  const pet: StoreBreedPet = params.get('pet') === 'cats' ? 'CAT' : 'DOG';
  const breeds = (data?.storeBreeds ?? []).filter((breed) => breed.pet === pet);
  const leader = leaderOf(breeds);
  const counted = breeds.find((breed) => breed.id === last && mine.includes(breed.id));
  const tap = (breed: StoreBreed) => {
    setLast(breed.id);
    return toggle(breed);
  };
  return (
    <Stack sx={{ gap: { xs: '24px', md: '36px' } }}>
      <ShelfHeading title={t('ecommStore.breeds.title')} description={t('ecommStore.breeds.intro')} />
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
        <PetSwitch shown={pet} />
        {/* Says what a tap did; until then, which breed leads. */}
        <Typography role="status" sx={{ color: T.muted, minHeight: '1.5em' }}>
          {counted ? t('ecommStore.breeds.counted', { count: counted.votes, vars: { name: counted.name } }) : null}
          {!counted && leader ? t('ecommStore.breeds.leading', { vars: { name: leader.name } }) : null}
        </Typography>
      </Stack>
      {loading && !data ? <Loader label={t('ecommStore.common.loading')} /> : null}
      {error ? <Alert severity="error">{parseApiError(error, t('ecommStore.common.loadFailed'))}</Alert> : null}
      <Box
        component="ul"
        aria-label={t('ecommStore.breeds.title')}
        sx={{ listStyle: 'none', p: 0, m: 0, display: 'grid', columnGap: { xs: '16px', md: '36px' }, rowGap: { xs: '28px', md: '44px' }, gridTemplateColumns: { xs: 'repeat(3, minmax(0, 1fr))', sm: 'repeat(4, minmax(0, 1fr))', md: 'repeat(6, minmax(0, 1fr))' } }}
      >
        {breeds.map((breed) => (
          <li key={breed.id}>
            <BreedCircle breed={breed} mine={mine.includes(breed.id)} onToggle={tap} />
          </li>
        ))}
      </Box>
      <Typography sx={{ color: T.muted }}>
        {t('ecommStore.breeds.missing')}{' '}
        <Link component={RouterLink} to={paths.contact}>
          {t('ecommStore.breeds.tellUs')}
        </Link>
      </Typography>
    </Stack>
  );
}
