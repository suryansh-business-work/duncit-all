import type { ApolloCache } from '@apollo/client';
import { useMutation, useQuery } from '@apollo/client/react';
import { notifyError } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';

import { useCart } from '../../app/providers/CartProvider';
import { useStoreSession } from '../../app/providers/SessionProvider';
import { MY_BREEDS, VOTE_BREED, type StoreBreed } from '../../graphql/breeds';
import { useStoreT } from '../../i18n';

/**
 * Which breeds this shopper said they have, and a tap that adds or takes back
 * one. Only a signed-in shopper counts: a tap before that opens sign-in, and
 * the breed tapped is counted once it is done. The count moves at once, and
 * goes back if the server says no. Every screen reads the same cached breed,
 * so they all move together.
 */
export function useBreedVotes() {
  const { t } = useStoreT();
  const { cartToken } = useCart();
  const { signedIn, signInThen } = useStoreSession();
  const variables = { cart_token: cartToken };
  const { data } = useQuery(MY_BREEDS, { variables, skip: !signedIn });
  const [send] = useMutation(VOTE_BREED);
  const mine = signedIn ? (data?.storeMyBreeds ?? []) : [];

  /** Notes in the cached list that this shopper has the breed, or no longer does. */
  const remember = (cache: ApolloCache, id: string, has: boolean) =>
    cache.updateQuery({ query: MY_BREEDS, variables }, (now) => {
      const others = (now?.storeMyBreeds ?? []).filter((other) => other !== id);
      return { storeMyBreeds: has ? [...others, id] : others };
    });

  const vote = async (breed: StoreBreed, voted: boolean) => {
    try {
      await send({
        variables: { ...variables, breed_id: breed.id, voted },
        optimisticResponse: { storeVoteBreed: { ...breed, votes: breed.votes + (voted ? 1 : -1) } },
        update: (cache) => remember(cache, breed.id, voted),
      });
    } catch (error) {
      notifyError(parseApiError(error, t('ecommStore.breeds.failed')));
    }
  };
  const toggle = (breed: StoreBreed) => (signedIn ? vote(breed, !mine.includes(breed.id)) : signInThen(() => vote(breed, true)));
  return { mine, toggle, remember, signedIn };
}
