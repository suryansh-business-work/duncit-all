import { useEffect } from 'react';
import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { logs } from '@duncit/logs';
import { SHOP_ORDERING_OPEN, type PodShopOrdering } from '@duncit/utils';

export const POD_SHOP_ORDERING = gql`
  query PodShopOrdering {
    podShopOrdering {
      open
      closed_product_ids
    }
  }
`;

/** Whether the pod shop takes orders, or is view only ("Coming soon"). Open
 * until the server says otherwise: it refuses a held order itself. Native
 * twin: hooks/useShopOrdering. */
export function useShopOrdering(): PodShopOrdering {
  const { data, error } = useQuery<{ podShopOrdering: PodShopOrdering }>(POD_SHOP_ORDERING, {
    fetchPolicy: 'cache-and-network',
  });
  useEffect(() => {
    if (error) logs.mWeb.error('useShopOrdering', 'load', { error });
  }, [error]);
  return data?.podShopOrdering ?? SHOP_ORDERING_OPEN;
}
