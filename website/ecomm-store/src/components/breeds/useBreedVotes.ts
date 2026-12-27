import { useMutation, useQuery } from '@apollo/client/react';
import { notifyError } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';

import { useCart } from '../../app/providers/CartProvider';
import { MY_BREEDS, VOTE_BREED, type StoreBreed } from '../../graphql/breeds';
import { useStoreT } from '../../i18n';

/**
 * Which breeds this shopper said they have, and a tap that adds or takes back
 * one. The count moves at once, and goes back if the server says no. Every
 * screen reads the same cached breed, so they all move together.
 */
export function useBreedVotes() {
  const { t } = useStoreT();
  const { cartToken } = useCart();
  const variables = { cart_token: cartToken };
  const { data } = useQuery(MY_BREEDS, { variables, skip: !cartToken });
  const [send] = useMutation(VOTE_BREED);
  const mine = data?.storeMyBreeds ?? [];

  const toggle = async (breed: StoreBreed) => {
    const voted = !mine.includes(breed.id);
    try {
      await send({
        variables: { ...variables, breed_id: breed.id, voted },
        optimisticResponse: { storeVoteBreed: { ...breed, votes: breed.votes + (voted ? 1 : -1) } },
        update: (cache) => {
          const others = mine.filter((id) => id !== breed.id);
          cache.writeQuery({ query: MY_BREEDS, variables, data: { storeMyBreeds: voted ? [...others, breed.id] : others } });
        },
      });
    } catch (error) {
      notifyError(parseApiError(error, t('ecommStore.breeds.failed')));
    }
  };
  return { mine, toggle };
}
