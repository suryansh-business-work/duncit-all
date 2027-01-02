import type { ReactNode } from 'react';
import type { BookingTerms } from '@duncit/utils';

import { useBookingTerms } from '@/hooks/useBookingTerms';

interface Props {
  podId?: string;
  productIds?: string[];
  children: (terms: BookingTerms | undefined) => ReactNode;
}

/** One read of the terms for a checkout that shows them in two places (the
 * "Before you pay" row and the line under Pay). Drawn inside the page's scroll,
 * so pull-to-refresh reads them again. */
export function WithBookingTerms({ podId, productIds, children }: Readonly<Props>) {
  const terms = useBookingTerms(podId, productIds);
  return <>{children(terms)}</>;
}
