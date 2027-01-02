import { useEffect, useState } from 'react';
import { logs } from '@duncit/logs';
import type { FoodSellerTerms } from '@duncit/utils';

import { FoodSellerTermsDocument } from '@/graphql/booking-terms';
import { graphqlRequest } from '@/services/graphql.client';

/** Who sells this venue's food. Undefined until it loads. */
export function useFoodSellerTerms(venueId: string): FoodSellerTerms | undefined {
  const [seller, setSeller] = useState<FoodSellerTerms>();

  useEffect(() => {
    let alive = true;
    graphqlRequest<{ foodSellerTerms: FoodSellerTerms }, { venueId: string }>(
      FoodSellerTermsDocument,
      { venueId },
    )
      .then((data) => alive && setSeller(data.foodSellerTerms))
      .catch((error: unknown) => logs.mobileApp.warn('food-seller-terms', 'load', { error }));
    return () => {
      alive = false;
    };
  }, [venueId]);

  return seller;
}
