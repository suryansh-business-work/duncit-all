import { useState } from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Alert, Box, ButtonBase, Link, Stack, TextField, Typography } from '@mui/material';
import { parseApiError } from '@duncit/utils';

import { PageSkeleton } from '../../components/PageSkeleton';
import { useStoreSession } from '../../app/providers/SessionProvider';
import { BreedCircle } from '../../components/breeds/BreedCircle';
import { NameBreedDialog } from '../../components/breeds/name-breed-form';
import { OtherCircle } from '../../components/breeds/OtherCircle';
import { useBreedVotes } from '../../components/breeds/useBreedVotes';
import { STORE_BREEDS, type StoreBreed, type StoreBreedPet } from '../../graphql/breeds';
import { paths } from '../../lib/paths';
import { usePageSeo } from '../../lib/usePageSeo';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';
import { filterChipSx } from '../shelf/filter-bar/chipSx';
import { ShelfHeading } from '../shelf/ShelfHeading';

const GRID_SX = { listStyle: 'none', p: 0, m: 0, display: 'grid', columnGap: { xs: '16px', md: '36px' }, rowGap: { xs: '28px', md: '44px' }, gridTemplateColumns: { xs: 'repeat(3, minmax(0, 1fr))', sm: 'repeat(4, minmax(0, 1fr))', md: 'repeat(6, minmax(0, 1fr))' } } as const;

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

interface VoteLineProps {
  signedIn: boolean;
  counted: StoreBreed | undefined;
  named: string;
  leader: StoreBreed | undefined;
}

/** Says what a tap did; until then, that voting needs sign-in, or which breed leads. */
function VoteLine({ signedIn, counted, named, leader }: Readonly<VoteLineProps>) {
  const { t } = useStoreT();
  const { openSignIn } = useStoreSession();
  const words = () => {
    if (counted) return t('ecommStore.breeds.counted', { count: counted.votes, vars: { name: counted.name } });
    if (named) return t('ecommStore.breeds.otherSaved', { vars: { name: named } });
    return leader ? t('ecommStore.breeds.leading', { vars: { name: leader.name } }) : null;
  };
  return (
    <Stack sx={{ gap: '4px', minHeight: '1.5em' }}>
      <Typography role="status" sx={{ color: T.muted }}>
        {words()}
      </Typography>
      {signedIn ? null : (
        <Link component="button" type="button" underline="always" onClick={openSignIn} sx={{ textAlign: 'left', minHeight: 32 }}>
          {t('ecommStore.breeds.signInFirst')}
        </Link>
      )}
    </Stack>
  );
}

/** /breeds: every breed as a round photo. One tap says "I have one" and counts it; "Other" takes a name that is not here. */
export function BreedsPage() {
  const { t } = useStoreT();
  usePageSeo(t('ecommStore.breeds.title'), t('ecommStore.breeds.intro'));
  const [params] = useSearchParams();
  const { data, loading, error } = useQuery(STORE_BREEDS);
  const { mine, toggle, signedIn } = useBreedVotes();
  const { signInThen } = useStoreSession();
  const [last, setLast] = useState('');
  const [named, setNamed] = useState('');
  const [search, setSearch] = useState('');
  const [naming, setNaming] = useState(false);
  const pet: StoreBreedPet = params.get('pet') === 'cats' ? 'CAT' : 'DOG';
  const breeds = (data?.storeBreeds ?? []).filter((breed) => breed.pet === pet);
  const wanted = search.trim().toLowerCase();
  const shown = breeds.filter((breed) => breed.name.toLowerCase().includes(wanted));
  const counted = breeds.find((breed) => breed.id === last && mine.includes(breed.id));
  const tap = (breed: StoreBreed) => {
    setLast(breed.id);
    setNamed('');
    toggle(breed);
  };
  const askName = () => (signedIn ? setNaming(true) : signInThen(() => setNaming(true)));
  const keep = (name: string, breed: StoreBreed | null) => {
    setLast(breed?.id ?? '');
    setNamed(breed ? '' : name);
    setNaming(false);
    setSearch('');
  };
  return (
    <Stack sx={{ gap: { xs: '24px', md: '36px' } }}>
      <ShelfHeading title={t('ecommStore.breeds.title')} description={t('ecommStore.breeds.intro')} />
      <Stack direction={{ xs: 'column', md: 'row' }} sx={{ alignItems: { md: 'center' }, gap: '16px 24px' }}>
        <PetSwitch shown={pet} />
        <TextField type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t('ecommStore.breeds.search')} slotProps={{ htmlInput: { 'aria-label': t('ecommStore.breeds.search') } }} sx={{ width: { md: 280 } }} />
        <VoteLine signedIn={signedIn} counted={counted} named={named} leader={leaderOf(breeds)} />
      </Stack>
      {loading && !data ? <PageSkeleton of="cards" /> : null}
      {error ? <Alert severity="error">{parseApiError(error, t('ecommStore.common.loadFailed'))}</Alert> : null}
      {breeds.length > 0 && shown.length === 0 ? <Typography>{t('ecommStore.breeds.noMatch', { vars: { text: search.trim() } })}</Typography> : null}
      {data ? (
        <Box component="ul" aria-label={t('ecommStore.breeds.title')} sx={GRID_SX}>
          {shown.map((breed) => (
            <li key={breed.id}>
              <BreedCircle breed={breed} mine={mine.includes(breed.id)} locked={!signedIn} onToggle={tap} />
            </li>
          ))}
          <li>
            <OtherCircle onOpen={askName} />
          </li>
        </Box>
      ) : null}
      {naming ? <NameBreedDialog pet={pet} typed={shown.length === 0 ? search.trim() : ''} onClose={() => setNaming(false)} onNamed={keep} /> : null}
    </Stack>
  );
}
