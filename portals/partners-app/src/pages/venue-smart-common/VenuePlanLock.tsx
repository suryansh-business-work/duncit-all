import type { ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { STUDIO_OPTION_LIST } from '@duncit/utils';
import { PlanLock } from '@duncit/venue-smart/plans';

interface Props {
  venueId: string;
  /** The page's test-id root, `venue-<catalogue key>`: the catalogue knows which features the tool needs. */
  tool: string;
  children: ReactNode;
}

/** A console tool behind the venue's plan; a page that needs no Venue Smart feature opens as it is. */
export default function VenuePlanLock({ venueId, tool, children }: Readonly<Props>) {
  const navigate = useNavigate();
  const option = STUDIO_OPTION_LIST.VENUE.find((item) => `venue-${item.key}` === tool);
  return (
    <PlanLock venueId={venueId} flags={option?.featureFlags ?? []} onSeePlans={() => navigate('/venues/plans')}>
      {children}
    </PlanLock>
  );
}
